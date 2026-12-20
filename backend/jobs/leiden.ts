import type { Query } from '../db.ts';
import { UpstreamError } from '../speedhive.ts';

export function isLeiden(location: any) {
  return (
    Number.isSafeInteger(location?.id) &&
    location.id > 0 &&
    location.id <= 2147483647 &&
    location.id !== 2822 &&
    location.trackLength === 250 &&
    /\b(leiden|de[ -]?vliet)\b/i.test(location.name ?? '') &&
    (!location.country ||
      /^(nl|nld|netherlands|the netherlands|nederland)$/i.test(
        location.country,
      ))
  );
}

export async function registerLeiden(
  db: Query,
  request: (path: string) => Promise<any>,
  year: number,
  retry: boolean,
  selected?: string,
) {
  const claimed = await db(
    `UPDATE cadology.control SET leiden_attempted=true
    WHERE (NOT leiden_attempted OR $1) AND NOT EXISTS
    (SELECT FROM cadology.rink WHERE city='Leiden') RETURNING singleton`,
    [retry],
  );
  if (!claimed.length) return;
  try {
    let id = Number(selected);
    if (!selected) {
      const catalogue = await request('/locations');
      const matches = Array.isArray(catalogue?.locations)
        ? catalogue.locations.filter(isLeiden)
        : [];
      if (matches.length !== 1) {
        console.warn(
          'Leiden location not unique or absent. Verify LEIDEN_LOCATION_ID and run register-leiden.',
        );
        return;
      }
      id = matches[0].id;
    }
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647 ||
      id === 2822
    ) {
      console.warn(
        'Leiden ID invalid. Correct LEIDEN_LOCATION_ID and run register-leiden.',
      );
      return;
    }
    const page = await request(
      '/locations/' +
        id +
        '/activities?year=' +
        year +
        '&count=1&offset=0&order=desc',
    );
    if (
      !isLeiden(page?.location) ||
      page.location.id !== id ||
      !Array.isArray(page.activities) ||
      !page.activities.length ||
      !(page.activityCount > 0)
    ) {
      console.warn(
        'Leiden not activated. Verify the 250 m activity feed and run register-leiden.',
      );
      return;
    }
    await db('SELECT cadology.register_leiden($1)', [id]);
    console.log('Verified Leiden 250 m, Speedhive ID', id);
  } catch (e) {
    if (!(e instanceof UpstreamError)) throw e;
    console.warn(
      'Leiden registration HTTP ' +
        e.status +
        '. Review before running register-leiden again.',
    );
  }
}
