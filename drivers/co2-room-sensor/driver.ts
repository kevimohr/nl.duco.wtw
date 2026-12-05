import AppService from '../../lib/AppService';
import DucoCommunicationPrintApi from '../../lib/api/DucoCommunicationPrintApi';
import DucoDevice from '../../lib/homey/DucoDevice';
import DucoDriver from '../../lib/homey/DucoDriver';
import NodeActionEnum from '../../lib/api/types/NodeActionEnum';

class CO2RoomSensorDriver extends DucoDriver {
  private async setZoneOverride(device: DucoDevice, value: number): Promise<boolean> {
    const api = AppService.create(this.homey).getDucoApi(device.getDucoBoxId());
    if (!(api instanceof DucoCommunicationPrintApi)) throw new Error('Override requires a communication print');
    const sensor = JSON.parse(await api.httpClient.get('/nodeinfoget?node=' + device.getDucoNodeId()));
    const zoneId = sensor.asso;
    if (sensor.devtype !== 'UCCO2' || !Number.isInteger(zoneId) || zoneId <= 0) {
      throw new Error('No associated ventilation zone found');
    }
    const zone = JSON.parse(await api.httpClient.get('/nodeinfoget?node=' + zoneId));
    if (zone.node !== zoneId || zone.devtype !== 'VLV') throw new Error('Associated node is not a ventilation zone');
    await api.setOverride(zoneId, value);
    device.updateNode();
    return true;
  }

  async onInit() {
    this.homey.flow.getActionCard('co2-room-sensor__set_zone_override').registerRunListener(async args => {
      const level = Number(args.level);
      if (!Number.isInteger(level) || level < 0 || level > 100) throw new Error('Ventilation must be an integer from 0 to 100');
      return this.setZoneOverride(args.device, level);
    });
    this.homey.flow.getActionCard('co2-room-sensor__restore_zone_auto').registerRunListener(async args => {
      return this.setZoneOverride(args.device, 255);
    });
    // init action card
    const changeVentilationStateAction = this.homey.flow.getActionCard('co2-room-sensor__change_ventilation_state');
    changeVentilationStateAction.registerRunListener((args, state) => {
      return args.device.postNodeAction({
        Action: NodeActionEnum.SetVentilationState,
        Val: args.ventilation_state
      }).then(() => {
        // trigger event ventilation_state_changed to update the widget data
        this.homey.api.realtime('ventilation_state_changed', {
          device_id: args.device.getAppId(),
          old_value: args.device.getCapabilityValue('ventilation_state'),
          new_value: args.ventilation_state,
        });

        // update capability value
        args.device.setCapabilityValue('ventilation_state', args.ventilation_state);
        args.device.updateNode();
      });
    });
    
    // init condition cards
    const ventilationStateCondition = this.homey.flow.getConditionCard('co2-room-sensor__ventilation_state_is');
    ventilationStateCondition.registerRunListener((args, state) => {
      return args.device.getCapabilityValue('ventilation_state') === args.state;
    });
  }
}

module.exports = CO2RoomSensorDriver;
