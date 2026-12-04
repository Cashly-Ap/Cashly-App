export type UnitKind = 'COUNT' | 'WEIGHT' | 'VOLUME' | 'LENGTH' | 'AREA';

export const UNIT_KINDS: readonly UnitKind[] = ['COUNT', 'WEIGHT', 'VOLUME', 'LENGTH', 'AREA'];

export const UNIT_KIND_LABEL_KEYS: Readonly<Record<UnitKind, string>> = {
  COUNT: 'platform.company.unitKinds.count',
  WEIGHT: 'platform.company.unitKinds.weight',
  VOLUME: 'platform.company.unitKinds.volume',
  LENGTH: 'platform.company.unitKinds.length',
  AREA: 'platform.company.unitKinds.area',
};

export const ALWAYS_ENABLED_UNIT = 'UNIT';

export interface UnitOption {
  code: string;
  label: string;
  symbol: string;
  kind: UnitKind;
  allowsDecimals: boolean;
}

export interface CompanyUnits {
  preset: string;
  enabledUnits: string[];
  availableUnits: UnitOption[];
}

export interface UnitPreset {
  code: string;
  label: string;
  units: string[];
}

export interface UpdateCompanyUnits {
  preset: string;
  units: string[];
}
