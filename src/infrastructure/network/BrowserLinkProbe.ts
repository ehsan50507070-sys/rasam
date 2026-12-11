import type {
  ILinkProbe,
  LinkProbeOptions,
  LinkProbeResult,
} from '../../core/abstractions/linkHealthRepository';
import { validateExternalUrl } from '../../core/services/externalLinkService';

const DEFAULT_TIMEOUT_MS = 8000;

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function createAbortError(): Error {
  const err = new Error('Scan cancelled by user');
  err.name = 'AbortError';
  return err;
}

export class BrowserLinkProbe implements ILinkProbe {
  public async probeUrlAsync(
    rawUrl: string,
    options: LinkProbeOptions,
  ): Promise<LinkProbeResult> {
    if (options.signal?.aborted) {
      throw createAbortError();
    }

    const validation = validateExternalUrl(rawUrl);
    if (!validation.isValid || !validation.normalizedUrl) {
      return {
        status: 'invalid',
        httpStatus: null,
        latencyMs: 0,
        errorMessage: 'INVALID_URL',
      };
    }

    const targetUrl = validation.normalizedUrl;
    const timeoutMs =
      typeof options.timeoutMs === 'number' && options.timeoutMs > 0
        ? options.timeoutMs
        : DEFAULT_TIMEOUT_MS;

    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => {
      controller.abort();
    };
    if (options.signal) {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const startedAt = nowMs();

    try {
      let response: Response;
      try {
        response = await fetch(targetUrl, {
          method: 'HEAD',
          mode: 'cors',
          redirect: 'follow',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (response.status === 405 || response.status === 501) {
          response = await fetch(targetUrl, {
            method: 'GET',
            mode: 'cors',
            redirect: 'follow',
            cache: 'no-store',
            signal: controller.signal,
          });
        }

        const latencyMs = Math.max(0, Math.round(nowMs() - startedAt));
        if (response.ok) {
          return {
            status: 'ok',
            httpStatus: response.status,
            latencyMs,
            errorMessage: null,
          };
        }
        if (response.status >= 400) {
          return {
            status: 'broken',
            httpStatus: response.status,
            latencyMs,
            errorMessage: `HTTP_${response.status}`,
          };
        }
        return {
          status: 'ok',
          httpStatus: response.status,
          latencyMs,
          errorMessage: null,
        };
      } catch (corsErr) {
        if (options.signal?.aborted) {
          throw createAbortError();
        }
        if (timedOut || controller.signal.aborted) {
          return {
            status: 'timeout',
            httpStatus: null,
            latencyMs: Math.max(0, Math.round(nowMs() - startedAt)),
            errorMessage: 'REQUEST_TIMEOUT',
          };
        }

        // CORS rejections surface as TypeError in fetch — retry once with no-cors
        if (corsErr instanceof TypeError) {
          try {
            const opaqueResponse = await fetch(targetUrl, {
              method: 'GET',
              mode: 'no-cors',
              redirect: 'follow',
              cache: 'no-store',
              signal: controller.signal,
            });
            const latencyMs = Math.max(0, Math.round(nowMs() - startedAt));
            if (opaqueResponse.type === 'opaque') {
              return {
                status: 'cors_opaque',
                httpStatus: null,
                latencyMs,
                errorMessage: 'CORS_OPAQUE',
              };
            }
            if (opaqueResponse.ok) {
              return {
                status: 'ok',
                httpStatus: opaqueResponse.status || null,
                latencyMs,
                errorMessage: null,
              };
            }
            return {
              status: 'broken',
              httpStatus: opaqueResponse.status || null,
              latencyMs,
              errorMessage:
                opaqueResponse.status >= 400
                  ? `HTTP_${opaqueResponse.status}`
                  : 'NETWORK_UNREACHABLE',
            };
          } catch {
            if (options.signal?.aborted) {
              throw createAbortError();
            }
            const latencyMs = Math.max(0, Math.round(nowMs() - startedAt));
            if (timedOut || controller.signal.aborted) {
              return {
                status: 'timeout',
                httpStatus: null,
                latencyMs,
                errorMessage: 'REQUEST_TIMEOUT',
              };
            }
            return {
              status: 'broken',
              httpStatus: null,
              latencyMs,
              errorMessage: 'NETWORK_UNREACHABLE',
            };
          }
        }

        return {
          status: 'broken',
          httpStatus: null,
          latencyMs: Math.max(0, Math.round(nowMs() - startedAt)),
          errorMessage: 'NETWORK_UNREACHABLE',
        };
      }
    } finally {
      clearTimeout(timer);
      if (options.signal) {
        options.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  }
}
