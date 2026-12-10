/* jslint node: true */

'use strict';

const Device = require('../Device');

class rtsGateOpenerDevice extends Device
{

	async onInit()
	{
		await super.onInit();
		this.registerCapabilityListener('open_button', this.onCapabilityOpen.bind(this));
		this.registerCapabilityListener('close_button', this.onCapabilityClose.bind(this));
		this.registerCapabilityListener('stop_button', this.onCapabilityStop.bind(this));

		const dd = this.getData();

		this.controllableName = '';
		if (dd.controllableName)
		{
			this.controllableName = dd.controllableName.toString().toLowerCase();
		}

		if (this.controllableName === 'ogp:gate')
		{
			await this.configureOgpGate();
		}

		if (this.controllableName === 'rts:garagedoorwithventilationpositionrtscomponent')
		{
			if (!this.hasCapability('my_position'))
			{
				this.addCapability('my_position')
				.then(this.registerCapabilityListener('my_position', this.onCapabilityMyPosition.bind(this)))
				.catch(this.error);
			}
			else
			{
				this.registerCapabilityListener('my_position', this.onCapabilityMyPosition.bind(this));
			}
		}
		else if (this.hasCapability('my_position'))
		{
			this.removeCapability('my_position')
			.catch(this.error);
		}

		this.boostSync = true;
	}

	async configureOgpGate()
	{
		let metadata = null;
		try
		{
			if (typeof this.homey.app.getDeviceMetadata === 'function')
			{
				metadata = await this.homey.app.getDeviceMetadata(this.getDeviceUrl());
			}
		}
		catch (error)
		{
			this.logInformationSafe('configureOgpGate', error.message || error);
		}

		const commands = metadata && metadata.definition && Array.isArray(metadata.definition.commands)
			? metadata.definition.commands
			: [];
		const states = metadata && metadata.definition && Array.isArray(metadata.definition.states)
			? metadata.definition.states
			: [];
		const attributes = metadata && Array.isArray(metadata.attributes) ? metadata.attributes : [];
		const supportedAliases = attributes.find((attribute) => (
			attribute && (attribute.name === 'core:SupportedAliases') && Array.isArray(attribute.value)
		));
		const pedestrianAlias = supportedAliases && supportedAliases.value.find((alias) => (
			alias && (alias.type === 'pedestrian') && alias.id
		));
		const supportsAliasCommand = commands.some((command) => (
			command && (command.commandName === 'goToAlias') && (command.nparams === 1)
		));

		this.ogpPedestrianAliasId = supportsAliasCommand && pedestrianAlias
			? String(pedestrianAlias.id)
			: '';
		this.ogpOpenClosedStateName = '';
		if (states.some((state) => state && (state.qualifiedName === 'core:OpenClosedPedestrianState')))
		{
			this.ogpOpenClosedStateName = 'core:OpenClosedPedestrianState';
		}
		else if (states.some((state) => state && (state.qualifiedName === 'core:OpenClosedState')))
		{
			this.ogpOpenClosedStateName = 'core:OpenClosedState';
		}

		if (this.ogpPedestrianAliasId)
		{
			if (!this.hasCapability('pedestrian'))
			{
				await this.addCapability('pedestrian');
			}
			this.registerCapabilityListener('pedestrian', this.onCapabilityPedestrian.bind(this));
		}
		else if (this.hasCapability('pedestrian'))
		{
			await this.removeCapability('pedestrian');
		}

		if (this.ogpOpenClosedStateName && !this.hasCapability('windowcoverings_closed'))
		{
			await this.addCapability('windowcoverings_closed');
		}
	}

	async onCapabilityPedestrian(value)
	{
		if (!value || !this.ogpPedestrianAliasId || (this.commandExecuting === 'goToAlias'))
		{
			return;
		}

		const deviceData = this.getData();
		if (this.executionId !== null)
		{
			await this.homey.app.cancelExecution(deviceData.label, this.executionId.id, this.executionId.local, deviceData.deviceURL);
		}

		const action = {
			name: 'goToAlias',
			parameters: [this.ogpPedestrianAliasId],
		};
		const result = await this.homey.app.executeDeviceAction(deviceData.label, deviceData.deviceURL, action, this.boostSync);
		this.commandExecuting = action.name;
		this.executionCmd = action.name;
		this.executionId = { id: result.execId, local: result.local };
	}

	async onCapabilityOpen(value)
	{
		if (this.commandExecuting === 'open')
		{
			// This command is still processing
			return;
		}

		await this.sendOpenCloseStop('open');
	}

	async onCapabilityClose(value)
	{
		if (this.commandExecuting === 'close')
		{
			// This command is still processing
			return;
		}

		await this.sendOpenCloseStop('close');
	}

	async onCapabilityStop(value)
	{
		if (this.commandExecuting === 'stop')
		{
			// This command is still processing
			return;
		}

		await this.sendOpenCloseStop('stop');
	}

	async onCapabilityMyPosition(value)
	{
		if (this.commandExecuting === 'my')
		{
			// This command is still processing
			return;
		}

		await this.sendOpenCloseStop('my');
	}

	async sendOpenCloseStop(value)
	{
		if (this.boostSync)
		{
			if (!await this.homey.app.boostSync())
			{
				throw (new Error('Failed to Boost Sync'));
			}
		}

		const deviceData = this.getData();
		if (this.executionId !== null)
		{
			await this.homey.app.cancelExecution(deviceData.label, this.executionId.id, this.executionId.local, deviceData.deviceURL);
		}

		let action;
		const actionParam = this.getSetting('open_command');
		if (actionParam && value === 'open')
		{
			action = {
				name: actionParam,
				parameters: [],
			};
		}
		else
		{
			action = {
				name: value,
				parameters: [],
			};
		}

		const result = await this.homey.app.executeDeviceAction(deviceData.label, deviceData.deviceURL, action, this.boostSync);
		this.commandExecuting = action.name;
		this.executionCmd = action.name;
		this.executionId = { id: result.execId, local: result.local };
	}

	async syncOgpGateState(states)
	{
		if (!this.ogpOpenClosedStateName || !Array.isArray(states))
		{
			return;
		}

		const openClosedState = states.find((state) => state && (state.name === this.ogpOpenClosedStateName));
		if (!openClosedState)
		{
			return;
		}

		const pedestrian = (openClosedState.value === 'pedestrian');
		await this.setCapabilityValue('windowcoverings_closed', openClosedState.value === 'closed');
		if (this.hasCapability('pedestrian') && (this.lastPedestrianState !== pedestrian))
		{
			this.lastPedestrianState = pedestrian;
			await this.setCapabilityValue('pedestrian', pedestrian);
			this.driver.triggerPedestrianChange(this, { pedestrian });
		}
	}

	async sync()
	{
		if (this.controllableName !== 'ogp:gate')
		{
			return;
		}
		await this.syncOgpGateState(await this.getStates());
	}

	// look for updates in the events array
	async syncEvents(events, local)
	{
		if (events === null)
		{
			return this.sync();
		}

		const myURL = this.getDeviceUrl();
		if (!local && this.homey.app.isLocalDevice(myURL))
		{
			// This device is handled locally so ignore cloud updates
			return myURL;
		}

		// Process events sequentially so they are in the correct order
		for (let i = 0; i < events.length; i++)
		{
			const element = events[i];
			if ((element.name === 'DeviceStateChangedEvent') && (element.deviceURL === myURL))
			{
				await this.syncOgpGateState(element.deviceStates);
			}
			else if (element.name === 'ExecutionRegisteredEvent')
			{
				if (!Array.isArray(element.actions))
				{
					continue;
				}
				for (let x = 0; x < element.actions.length; x++)
				{
					if (myURL === element.actions[x].deviceURL)
					{
						if (!this.executionId || (this.executionId.id !== element.execId))
						{
							this.executionId = { id: element.execId, local };
							if (element.actions[x].commands)
							{
								this.executionCmd = element.actions[x].commands[0].name;
							}
							else
							{
								this.executionCmd = element.actions[x].command;
							}
							if (!local && this.boostSync)
							{
								if (!await this.homey.app.boostSync())
								{
									this.executionCmd = '';
									this.executionId = null;
								}
							}
						}
					}
				}
			}
			else if (element.name === 'ExecutionStateChangedEvent')
			{
				if ((element.newState === 'COMPLETED') || (element.newState === 'FAILED'))
				{
					if (this.executionId && (this.executionId.id === element.execId))
					{
						if (!local && this.boostSync)
						{
							await this.homey.app.unBoostSync();
						}

						this.homey.app.triggerCommandComplete(this, this.executionCmd, (element.newState === 'COMPLETED'));
						this.driver.triggerDeviceCommandComplete(this, this.executionCmd, (element.newState === 'COMPLETED'));
						this.commandExecuting = '';
						this.executionId = null;
						this.executionCmd = '';
					}
				}
			}
		}

		return myURL;
	}

}

module.exports = rtsGateOpenerDevice;
