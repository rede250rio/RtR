import type { Address } from '../types/workshop';

export interface ViaCepResponse {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean;
}

export interface ViaCepLookupResult {
  ok: boolean;
  address?: Partial<Address>;
  error?: string;
}

export function normalizeCep(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 8);
}

export function formatCep(raw: string): string {
  const digits = normalizeCep(raw);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function parseViaCepPayload(data: ViaCepResponse): ViaCepLookupResult {
  if (!data || data.erro) {
    return {
      ok: false,
      error: 'CEP não encontrado na base dos Correios.',
    };
  }

  return {
    ok: true,
    address: {
      cep: data.cep ? formatCep(data.cep) : '',
      street: data.logradouro ?? '',
      complement: data.complemento ?? '',
      neighborhood: data.bairro ?? '',
      city: data.localidade ?? '',
      state: data.uf ?? '',
    },
  };
}

export async function fetchAddressByCep(rawCep: string): Promise<ViaCepLookupResult> {
  const cleanCep = normalizeCep(rawCep);
  if (cleanCep.length !== 8) {
    return {
      ok: false,
      error: 'Informe um CEP válido com 8 dígitos.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`, {
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        error: 'Não foi possível consultar o ViaCEP no momento.',
      };
    }
    const json = (await response.json()) as ViaCepResponse;
    return parseViaCepPayload(json);
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Tempo limite excedido ao consultar o ViaCEP.'
        : 'Falha de conexão com o serviço ViaCEP.';
    return { ok: false, error: message };
  } finally {
    clearTimeout(timeout);
  }
}
