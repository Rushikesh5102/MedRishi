import {
  ArgumentsHost,
  BadRequestException,
  CallHandler,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NestInterceptor,
  NestMiddleware,
  PipeTransform,
} from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { Observable, map } from 'rxjs';
import { ZodError, type ZodSchema } from 'zod';
import { generateUuidV7 } from '@medrishi/shared';
import type { ApiEnvelope } from '@medrishi/types';

export interface RequestWithContext extends Request {
  correlationId?: string;
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestWithContext, res: Response, next: NextFunction): void {
    const incoming = req.header('x-request-id');
    const correlationId = incoming && incoming.length <= 64 ? incoming : `req_${generateUuidV7()}`;
    req.correlationId = correlationId;
    res.setHeader('X-Request-Id', correlationId);
    next();
  }
}

export class ZodValidationPipe<T> implements PipeTransform {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const details = (parsed.error as ZodError).issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details,
      });
    }
    return parsed.data;
  }
}

@Injectable()
export class ResponseEnvelopeInterceptor<T> implements NestInterceptor<T, ApiEnvelope<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiEnvelope<T>> {
    const req = context.switchToHttp().getRequest<RequestWithContext>();
    const requestId = req.correlationId ?? `req_${generateUuidV7()}`;

    return next.handle().pipe(
      map((payload: unknown) => {
        if (payload && typeof payload === 'object' && '__pagination' in payload && 'items' in payload) {
          const paged = payload as {
            items: T;
            __pagination: { total: number; page: number; limit: number };
          };
          return {
            data: paged.items,
            meta: {
              requestId,
              timestamp: new Date().toISOString(),
              pagination: paged.__pagination,
            },
            error: null,
          };
        }
        return {
          data: payload as T,
          meta: {
            requestId,
            timestamp: new Date().toISOString(),
          },
          error: null,
        };
      }),
    );
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<RequestWithContext>();
    const requestId = req.correlationId ?? `req_${generateUuidV7()}`;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details: Array<{ field?: string; message: string }> | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
        code = HttpStatus[status] ?? 'HTTP_ERROR';
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        code = typeof obj.code === 'string' ? obj.code : HttpStatus[status] ?? 'HTTP_ERROR';
        message = typeof obj.message === 'string' ? obj.message : message;
        if (Array.isArray(obj.details)) {
          details = obj.details as Array<{ field?: string; message: string }>;
        }
      }
    } else {
      this.logger.error(
        `Unhandled error [${requestId}] ${req.method} ${req.url}: ${
          exception instanceof Error ? exception.message : String(exception)
        }`,
      );
    }

    const envelope: ApiEnvelope<null> = {
      data: null,
      meta: {
        requestId,
        timestamp: new Date().toISOString(),
      },
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    };

    res.status(status).json(envelope);
  }
}
