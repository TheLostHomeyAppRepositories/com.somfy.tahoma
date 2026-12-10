/* jslint node: true */

'use strict';

const Driver = require('../Driver');

/**
 * Driver class for the remote controller with the "rts:GateOpenerRTSComponent" controllable name in TaHoma
 * @extends {Driver}
 */
class rtsGateOpenerDriver extends Driver
{

	async onInit()
	{
		this.deviceType = ['rts:GateOpenerRTSComponent', 'rts:GarageDoorRTSComponent', 'ogp:GarageDoor', 'rts:SlidingGateOpenerRTSComponent', 'rts:GarageDoorWithVentilationPositionRTSComponent'];
		this.pedestrian_changedTrigger = this.homey.flow.getDeviceTriggerCard('pedestrian_changed');
		await super.onInit();
	}

	triggerPedestrianChange(device, tokens)
	{
		if (this.pedestrian_changedTrigger)
		{
			this.triggerFlow(this.pedestrian_changedTrigger, device, tokens);
		}
		return this;
	}

}

module.exports = rtsGateOpenerDriver;
