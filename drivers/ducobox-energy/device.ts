import DucoDevice from '../../lib/homey/DucoDevice';
import FlowHelper from '../../lib/FlowHelper';
import NodeInterface from '../../lib/api/types/NodeInterface';
class DucoboxEnergyDevice extends DucoDevice {
  async initCapabilities() {
    if (this.hasCapability('energy_bypass_state')) await this.removeCapability('energy_bypass_state');
    await this.setCapabilityOptions('energy_filter', { units: { en: 'days', nl: 'dagen' } });
    for (const id of ['energy_comfort', 'energy_supply_pwm', 'energy_exhaust_pwm', 'energy_moisture']) {
      if (!this.hasCapability(id)) await this.addCapability(id);
    }
    await this.setCapabilityOptions('measure_humidity', { decimals: 1 });
    await this.setCapabilityOptions('ventilation_flow_level_target', { title: { en: 'Target ventilation', nl: 'Gewenste ventilatie' } });
  }
  updateByNode(node: NodeInterface): void {
    const info = node.Energy?.EnergyInfo;
    const fan = node.Energy?.EnergyFan;
    const number = (v: unknown, divisor = 1): number | null => typeof v === 'number' && Number.isFinite(v) ? v / divisor : null;
    const values: Record<string, number | string | boolean | null> = {
      measure_humidity: number(node.Sensor?.Rh?.Val),
      ventilation_mode: node.Ventilation?.Mode?.Val ?? null,
      ventilation_flow_level_target: number(node.Ventilation?.FlowLvlTgt?.Val),
      energy_oda: number(info?.TempODA, 10),
      energy_sup: number(info?.TempSUP, 10),
      energy_eta: number(info?.TempETA, 10),
      energy_eha: number(info?.TempEHA, 10),
      energy_supply_rpm: number(fan?.SupplyFanSpeed, 1),
      energy_exhaust_rpm: number(fan?.ExhaustFanSpeed, 1),
      energy_filter: number(info?.FilterRemainingTime, 1),
      energy_bypass: info?.BypassStatus === 0 ? '0' : info?.BypassStatus === 1 ? '1' : null,
      energy_frost: typeof info?.FrostProtState === 'boolean' ? info.FrostProtState : null,
      energy_comfort: number(node.Energy?.ComfortTemperature, 10),
      energy_supply_pwm: number(fan?.SupplyFanPwmPercentage),
      energy_exhaust_pwm: number(fan?.ExhaustFanPwmPercentage),
      energy_efficiency: null,
      energy_moisture: number(node.Energy?.MoistureDetection),
    };
    const oda = number(info?.TempODA), sup = number(info?.TempSUP), eta = number(info?.TempETA);
    if (oda !== null && sup !== null && eta !== null && Math.abs(eta - oda) >= 20 && info?.BypassStatus === 0 && info?.FrostProtState === false) {
      values.energy_efficiency = Math.round(1000 * (sup - oda) / (eta - oda)) / 10;
    }
    for (const [capability, value] of Object.entries(values)) {
      if (capability === 'energy_moisture') {
        if (!this.hasCapability(capability)) continue;
        const old = this.getCapabilityValue(capability);
        this.setCapabilityValue(capability, value).then(() => {
          if (typeof old === 'number' && typeof value === 'number') {
            FlowHelper.triggerChangedValueFlowCards(this, old, value, 'ducobox-energy__moisture_changed');
          }
        }).catch(error => this.error(capability, error));
      } else {
        this.setCapabilityValue(capability, value).catch(error => this.error(capability, error));
      }
    }
  }
}
module.exports = DucoboxEnergyDevice;
