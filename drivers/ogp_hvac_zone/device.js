/* jslint node: true */

'use strict';

const SensorDevice = require('../SensorDevice');

const CapabilitiesXRef = [
	{
		homeyName: 'onoff',
		somfyNameGet: 'core:OnOffState',
		somfyNameSet: ['off', 'on'],
		parameters: '',
		compare: ['off', 'on'],
	},
	{
		homeyName: 'measure_temperature',
		somfyNameGet: 'core:TemperatureState',
		somfyNameSet: [],
	},
	{
		homeyName: 'target_temperature',
		somfyNameGet: 'core:TargetTemperatureState',
		somfyNameSet: ['setTargetTemperature'],
	},
];

const HomeyModeToSomfyMode = {
	auto: 'auto',
	cool: 'cool',
	dry: 'dry',
	fanOnly: 'fan',
	heat: 'heat',
};

const SomfyModeToHomeyMode = {
	auto: 'auto',
	cool: 'cool',
	dry: 'dry',
	fan: 'fanOnly',
	heat: 'heat',
};

class OgpHvacZoneDevice extends SensorDevice
{

	async onInit()
	{
		this.boostSync = true;
		this.hvacOn = null;
		this.somfyMode = null;
		this.executionCommands = [];
		this.registerCapabilityListener('ac_thermostat_mode', this.onCapabilityThermostatMode.bind(this));
		await super.onInit(CapabilitiesXRef);
	}

	async onAdded()
	{
		await super.onAdded();
		this.updateHvacState(await this.getStates());
		await this.syncThermostatMode();
	}

	async onCapabilityThermostatMode(value, opts)
	{
		if (opts && opts.fromCloudSync)
		{
			await this.setCapabilityValue('ac_thermostat_mode', value);
			return;
		}

		let action;
		if (value === 'off')
		{
			action = { name: 'off', parameters: [] };
		}
		else
		{
			const mode = HomeyModeToSomfyMode[value];
			if (!mode)
			{
				throw new Error(`Unsupported HVAC mode: ${value}`);
			}
			action = { name: 'setMode', parameters: [mode] };
		}

		const deviceData = this.getData();
		const result = await this.homey.app.executeDeviceAction(
			deviceData.label,
			deviceData.deviceURL,
			action,
			this.boostSync,
		);
		this.executionCmd = action.name;
		this.executionId = { id: result.execId, local: result.local };
		const executionIndex = this.executionCommands.findIndex((execution) => execution.name === action.name);
		if (executionIndex < 0)
		{
			this.executionCommands.push({ id: result.execId, name: action.name, local: result.local });
		}
		else
		{
			await this.homey.app.unBoostSync();
		}
	}

	async syncEvents(events, local)
	{
		if (events === null)
		{
			const states = await this.getStates();
			this.updateHvacState(states);
			await this.syncEventsList(null, CapabilitiesXRef, local);
			await this.syncThermostatMode();
			return;
		}

		if (!Array.isArray(events))
		{
			await this.syncEventsList(events, CapabilitiesXRef, local);
			return;
		}

		const deviceUrl = this.getDeviceUrl();
		if (!local && this.homey.app.isLocalDevice(deviceUrl))
		{
			return;
		}

		for (const event of events)
		{
			if (!event || event.name !== 'DeviceStateChangedEvent'
				|| !this.isRelatedDeviceURL(event.deviceURL, deviceUrl)
				|| !Array.isArray(event.deviceStates))
			{
				continue;
			}

			this.updateHvacState(event.deviceStates);
		}

		await this.syncEventsList(events, CapabilitiesXRef, local);
		await this.syncThermostatMode();
	}

	updateHvacState(states)
	{
		if (!Array.isArray(states))
		{
			return;
		}

		for (const state of states)
		{
			if (!state)
			{
				continue;
			}
			if (state.name === 'core:OnOffState')
			{
				const value = String(state.value).toLowerCase();
				if ((value === 'on') || (state.value === true))
				{
					this.hvacOn = true;
				}
				else if ((value === 'off') || (state.value === false))
				{
					this.hvacOn = false;
				}
			}
			else if (state.name === 'core:ModeState')
			{
				const mode = String(state.value).toLowerCase();
				if (mode === 'off' || Object.prototype.hasOwnProperty.call(SomfyModeToHomeyMode, mode))
				{
					this.somfyMode = mode;
				}
			}
		}
	}

	async syncThermostatMode()
	{
		if (this.hvacOn === false || (this.hvacOn === null && this.somfyMode === 'off'))
		{
			await this.setCapabilityValue('ac_thermostat_mode', 'off');
			return;
		}

		if (this.somfyMode && this.somfyMode !== 'off' && this.hvacOn !== false)
		{
			const mode = SomfyModeToHomeyMode[this.somfyMode];
			if (mode)
			{
				await this.setCapabilityValue('ac_thermostat_mode', mode);
			}
		}
	}

}

module.exports = OgpHvacZoneDevice;
