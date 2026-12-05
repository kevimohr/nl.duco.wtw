import AppService from '../../lib/AppService';
import DucoCommunicationPrintApi from '../../lib/api/DucoCommunicationPrintApi';
import DucoDevice from '../../lib/homey/DucoDevice';
import DucoDriver from '../../lib/homey/DucoDriver';
module.exports = class DucoboxEnergyDriver extends DucoDriver {
  private async setOverride(device: DucoDevice, value: number): Promise<boolean> {
    const api = AppService.create(this.homey).getDucoApi(device.getDucoBoxId());
    if (!(api instanceof DucoCommunicationPrintApi)) throw new Error('Override requires a communication print');
    await api.setOverride(device.getDucoNodeId(), value);
    return true;
  }
  async onInit() {
    this.homey.flow.getActionCard('ducobox-energy__set_override').registerRunListener(async (args) => {
      const level = Number(args.level);
      if (!Number.isInteger(level) || level < 0 || level > 100) throw new Error('Ventilation must be an integer from 0 to 100');
      return this.setOverride(args.device, level);
    });
    this.homey.flow.getActionCard('ducobox-energy__restore_auto').registerRunListener(async (args) => {
      return this.setOverride(args.device, 255);
    });
    this.homey.flow.getConditionCard('ducobox-energy__moisture_above').registerRunListener(args => {
      const value = args.device.getCapabilityValue('energy_moisture');
      return typeof value === 'number' && Number.isFinite(value) && value > args.limit;
    });
    this.homey.flow.getConditionCard('ducobox-energy__filter_below').registerRunListener((args) => {
      const value = args.device.getCapabilityValue('energy_filter');
      return typeof value === 'number' && Number.isFinite(value) && value <= args.limit;
    });
  }
};
