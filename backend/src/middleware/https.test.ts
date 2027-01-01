import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { requireHttps, securityHeaders } from './https.js';

function mockResponse() {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let body: unknown;
  const res = {
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  };
  return {
    res: res as unknown as Response,
    headers,
    status: () => statusCode,
    body: () => body,
  };
}

describe('HTTPS and security headers', () => {
  it('allows local HTTP outside production', () => {
    const previous = env.production;
    env.production = false;
    let continued = false;
    requireHttps({ path: '/api/v1/documents', secure: false, header: () => undefined } as unknown as Request, mockResponse().res, (() => {
      continued = true;
    }) as NextFunction);
    env.production = previous;
    assert.equal(continued, true);
  });

  it('rejects production HTTP except health checks', () => {
    const previous = env.production;
    env.production = true;
    const blocked = mockResponse();
    let continued = false;
    requireHttps({ path: '/api/v1/documents', secure: false, header: () => undefined } as unknown as Request, blocked.res, (() => {
      continued = true;
    }) as NextFunction);
    assert.equal(continued, false);
    assert.equal(blocked.status(), 400);

    let healthContinued = false;
    requireHttps({ path: '/health', secure: false, header: () => undefined } as unknown as Request, mockResponse().res, (() => {
      healthContinued = true;
    }) as NextFunction);
    env.production = previous;
    assert.equal(healthContinued, true);
  });

  it('sets security headers and HSTS in production', () => {
    const previous = env.production;
    env.production = true;
    const response = mockResponse();
    securityHeaders({} as Request, response.res, (() => undefined) as NextFunction);
    env.production = previous;
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains');
  });
});
