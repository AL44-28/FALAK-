import {budget} from './simulation.js';
import {delivery} from './probability-core.js';

export function directionalRadio(geometry, radio, threshold=3) {
  if (!geometry?.access || !radio) return null;
  const values=budget(geometry.range,geometry.off_axis,radio);
  const bandwidth=radio.phy_rate_bps/2;
  const snrOffset=10*Math.log10(radio.phy_rate_bps/bandwidth);
  const direction=(ebno,ber)=>{
    const snr=ebno+snrOffset,pass=snr>=threshold;
    const packet=Math.exp(radio.packet_bits*Math.log1p(-ber));
    const deliveryProbability=pass?delivery(packet,radio.copies):0;
    return {snr,ber,pass,deliveryProbability,goodput:radio.packet_bits*radio.packets_per_second_per_user*deliveryProbability};
  };
  const ul=direction(values.ul_ebno_db,values.ul_ber),dl=direction(values.dl_ebno_db,values.dl_ber);
  return {ul,dl,connected:ul.pass&&dl.pass,exchangeProbability:ul.deliveryProbability*dl.deliveryProbability,
    threshold,range:geometry.range,elevation:geometry.elevation};
}

export const snrLabel=link=>link?link.snr.toFixed(2)+' dB':'—';
