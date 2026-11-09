import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from '../app.module';
import { IS_PUBLIC } from '../common/public.decorator';
import { REQUIRED_ROLES } from '../common/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { SERVICE_SCOPED_ROUTES } from './route-access.manifest';

type Route = { key: string; isPublic: boolean; hasRoles: boolean };

const joinPath = (...parts: string[]) => `/${parts.join('/')}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');
const asPaths = (value: unknown): string[] => (Array.isArray(value) ? value : [value ?? '']).map(String);

/** Every HTTP route in the real application module, with how it is protected. */
async function discoverRoutes(): Promise<Route[]> {
  // Compile only: no `init()`, so no database connection and no background timers start.
  const moduleRef = await Test.createTestingModule({ imports: [AppModule, DiscoveryModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();
  const reflect = (key: string, target: object) => Reflect.getMetadata(key, target) as unknown;
  const routes: Route[] = [];
  for (const wrapper of moduleRef.get(DiscoveryService).getControllers()) {
    const controller = wrapper.metatype;
    if (!controller) continue;
    const base = asPaths(reflect(PATH_METADATA, controller));
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = (controller.prototype as Record<string, unknown>)[name];
      if (typeof handler !== 'function' || name === 'constructor') continue;
      const method = reflect(METHOD_METADATA, handler);
      if (method === undefined) continue;
      const roles = (reflect(REQUIRED_ROLES, handler) ?? reflect(REQUIRED_ROLES, controller)) as unknown[] | undefined;
      const isPublic = Boolean(reflect(IS_PUBLIC, handler) ?? reflect(IS_PUBLIC, controller));
      for (const prefix of base)
        for (const path of asPaths(reflect(PATH_METADATA, handler)))
          routes.push({
            key: `${RequestMethod[method as number]} ${joinPath(prefix, path)}`,
            isPublic,
            hasRoles: Boolean(roles?.length),
          });
    }
  }
  await moduleRef.close();
  return routes.sort((a, b) => a.key.localeCompare(b.key));
}

describe('route access classification', () => {
  let routes: Route[];
  beforeAll(async () => {
    routes = await discoverRoutes();
  });

  it('finds the application routes', () => {
    expect(routes.length).toBeGreaterThan(100);
  });

  it('classifies every route: public, role-restricted, or explicitly service-scoped', () => {
    const unclassified = routes.filter((route) => !route.isPublic && !route.hasRoles).map((route) => route.key);
    if (process.env.UPDATE_ROUTE_MANIFEST === '1') {
      const body = unclassified.map((key) => `  '${key}',`).join('\n');
      const file = join(__dirname, 'route-access.manifest.ts');
      const source = require('node:fs').readFileSync(file, 'utf8') as string;
      writeFileSync(
        file,
        source.replace(
          /export const SERVICE_SCOPED_ROUTES: readonly string\[\] = \[[\s\S]*?\];/,
          `export const SERVICE_SCOPED_ROUTES: readonly string[] = [\n${body}\n];`,
        ),
      );
      return;
    }
    const listed = new Set(SERVICE_SCOPED_ROUTES);
    const missing = unclassified.filter((key) => !listed.has(key));
    expect({ missingFromManifest: missing }).toEqual({ missingFromManifest: [] });
  });

  it('keeps the manifest honest: no stale, duplicate or already-protected entries', () => {
    if (process.env.UPDATE_ROUTE_MANIFEST === '1') return;
    const byKey = new Map(routes.map((route) => [route.key, route]));
    const stale = SERVICE_SCOPED_ROUTES.filter((key) => !byKey.has(key));
    const alreadyProtected = SERVICE_SCOPED_ROUTES.filter(
      (key) => byKey.get(key)?.isPublic || byKey.get(key)?.hasRoles,
    );
    const duplicates = SERVICE_SCOPED_ROUTES.filter((key, index) => SERVICE_SCOPED_ROUTES.indexOf(key) !== index);
    expect({ stale, alreadyProtected, duplicates }).toEqual({ stale: [], alreadyProtected: [], duplicates: [] });
  });
});
