/* jslint node: true */

'use strict';

const Driver = require('../Driver');

class OgpHvacZoneDriver extends Driver
{

	async onInit()
	{
		this.deviceType = ['ogp:HvacZone'];
	}

}

module.exports = OgpHvacZoneDriver;
