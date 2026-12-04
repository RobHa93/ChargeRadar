import { ChipRadioGroup } from '../../components/Chips';
import { RADIUS_OPTIONS, type RadiusKm } from './searchParams';

const OPTIONS = RADIUS_OPTIONS.map((km) => ({ value: km, label: `${km} km` }));

interface RadiusPickerProps {
  value: RadiusKm;
  onChange: (radius: RadiusKm) => void;
  inlineLegend?: boolean;
}

export function RadiusPicker({ value, onChange, inlineLegend = true }: RadiusPickerProps) {
  return (
    <ChipRadioGroup
      legend="Umkreis"
      options={OPTIONS}
      value={value}
      onChange={onChange}
      inlineLegend={inlineLegend}
    />
  );
}
