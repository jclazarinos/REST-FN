import { describe, expect, it } from 'vitest';
import { rucValido } from './documentos';

describe('RN-92 RUC con dígito verificador', () => {
  it('Acepta_RUC_validos', () => {
    expect(rucValido('20131312955')).toBe(true); // SUNAT
    expect(rucValido('20600000005')).toBe(true);
    expect(rucValido('10467793549')).toBe(true); // persona natural con negocio
  });

  it('Rechaza_verificador_longitud_o_prefijo_incorrectos', () => {
    expect(rucValido('20131312954')).toBe(false);
    expect(rucValido('2013131295')).toBe(false);
    expect(rucValido('30131312955')).toBe(false);
    expect(rucValido('2013131295A')).toBe(false);
  });
});
