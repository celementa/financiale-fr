import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

export const load = <T>(file: string): T =>
  parse(readFileSync(join(process.cwd(), 'src/data', file), 'utf8')) as T;

export interface Link { label: string; href: string }
export interface Membership { brand: string; pole?: string; role?: string; specialty?: string }
export interface Person { name: string; photo: string; email?: string; memberships: Membership[] }
export interface Brand {
  name: string; fullName?: string; bannerLabel: string; href: string; entity: string;
  logo?: string; description: string; addressKey: string;
}
export interface Address { label: string; line: string; phone: string; phoneIntl: string; mapsUrl: string }

export const site = load<any>('site.yaml');

const brandsFile = load<any>('brands.yaml');
export const brandOrder: string[] = brandsFile._order;
export const addresses: Record<string, Address> = brandsFile._addresses;
export const brands: Record<string, Brand> = Object.fromEntries(
  Object.entries(brandsFile).filter(([k]) => !k.startsWith('_')),
) as Record<string, Brand>;
export const brandList = brandOrder.map((id) => ({ id, ...brands[id] }));

const teamFile = load<any>('team.yaml');
export const poles: Record<string, string> = teamFile._poles;
export const poleOrder = Object.keys(poles);
export const people: Record<string, Person> = Object.fromEntries(
  Object.entries(teamFile).filter(([k]) => !k.startsWith('_')),
) as Record<string, Person>;

for (const [id, p] of Object.entries(people)) {
  for (const m of p.memberships) {
    if (m.brand !== 'groupe' && !brands[m.brand]) throw new Error(`team.yaml : marque inconnue « ${m.brand} » pour ${id}`);
    if (m.brand !== 'groupe' && !poles[m.pole ?? '']) throw new Error(`team.yaml : pôle inconnu « ${m.pole} » pour ${id}`);
  }
}

export interface Card {
  id: string; name: string; photo: string; email?: string;
  pole: string; role: string; specialty: string; brands: string[];
}

const isPartner = (role = '') => /^associ/i.test(role);

/**
 * Trombinoscope trié : par pôle, puis associés en premier, puis ordre du fichier.
 * - brand fourni  : membres de cette marque, avec la fonction propre à cette marque ;
 * - brand absent  : tout le groupe (hors direction du groupe), chaque personne une seule fois.
 */
export function directory(brand?: string): Card[] {
  const order = Object.keys(people);
  const cards: Card[] = [];
  for (const id of order) {
    const p = people[id];
    const ms = p.memberships.filter((m) => m.brand !== 'groupe' && (!brand || m.brand === brand));
    if (!ms.length) continue;
    const m = ms[0];
    cards.push({
      id, name: p.name, photo: p.photo, email: p.email,
      pole: m.pole!, role: m.role ?? '', specialty: m.specialty ?? '',
      brands: [...new Set(p.memberships.filter((x) => x.brand !== 'groupe').map((x) => x.brand))],
    });
  }
  return cards.sort((a, b) =>
    poleOrder.indexOf(a.pole) - poleOrder.indexOf(b.pole)
    || Number(isPartner(b.role)) - Number(isPartner(a.role))
    || order.indexOf(a.id) - order.indexOf(b.id));
}

/** Direction du groupe (Vincent et Carole). */
export function leaders(): Card[] {
  return Object.entries(people)
    .filter(([, p]) => p.memberships.some((m) => m.brand === 'groupe'))
    .map(([id, p]) => {
      const m = p.memberships.find((x) => x.brand === 'groupe')!;
      return { id, name: p.name, photo: p.photo, email: p.email, pole: 'groupe', role: m.role ?? '', specialty: m.specialty ?? '', brands: [] };
    });
}

/** Sélection de personnes par identifiant (blocs « team » des pages expertise). */
export function members(ids: string[], roles: Record<string, string> = {}, brand?: string) {
  return ids.map((id) => {
    const p = people[id];
    if (!p) throw new Error(`Membre d'équipe inconnu : "${id}" (voir src/data/team.yaml)`);
    const m = p.memberships.find((x) => !brand || x.brand === brand) ?? p.memberships[0];
    return { id, name: p.name, photo: p.photo, role: roles[id] ?? m.role ?? '', specialty: m.specialty ?? '' };
  });
}

/** Encode une adresse e-mail en entités HTML (gêne les robots de collecte simples). */
export const obfuscate = (s: string) => [...s].map((c) => `&#${c.charCodeAt(0)};`).join('');

/** Découpe un titre multi-lignes (\n) en lignes pour <br>. */
export const lines = (s = '') => s.split('\n');
