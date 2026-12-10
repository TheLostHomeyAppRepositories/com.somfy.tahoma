/* jslint node: true */

'use strict';

const WindowCoveringsDevice = require('../WindowCoveringsDevice');

/**
 * @extends {WindowCoveringsDevice}
 */
class InteriorBlindDevice extends WindowCoveringsDevice {

	async onInit() {
		if (this.hasCapability('lock_state'))
		{
			this.removeCapability('lock_state').catch(this.error);
		}

		if (this.hasCapability('windowcoverings_state.rts'))
		{
			this.removeCapability('windowcoverings_state.rts').catch(this.error);
			this.addCapability('windowcoverings_state').catch(this.error);
		}
		const dd = this.getData();
		let controllableName = '';
		if (dd.controllableName)
		{
			controllableName = dd.controllableName.toString().toLowerCase();
		}
		this.controllableName = controllableName;

		if (!this.hasCapability('my_position'))
		{
			await this.addCapability('my_position');
		}
		if ((controllableName === 'ogp:shutter') && !this.hasCapability('windowcoverings_set'))
		{
			await this.addCapability('windowcoverings_set');
		}
		if ((controllableName === 'ogp:shutter') && !this.hasCapability('windowcoverings_closed'))
		{
			await this.addCapability('windowcoverings_closed');
		}
		if (controllableName === 'profalux868:profalux868rollershutter')
		{
			this.myCommand = 'goToMemorized1Position';
		}

		await super.onInit();

		if ((controllableName === 'ogp:blind') || (controllableName === 'ogp:shutter'))
		{
			this.myCommand = 'goToAlias';
			this.myParameter = ['1'];
		}

		if (controllableName !== 'ogp:shutter')
		{
			this.positionStateName = '';
			this.openClosedStateName = '';
		}
		this.boostSync = true;
	}

	async sync() {
		if (this.controllableName === 'ogp:shutter')
		{
			await super.sync();
		}
	}

}

module.exports = InteriorBlindDevice;
