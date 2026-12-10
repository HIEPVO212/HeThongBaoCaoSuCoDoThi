/**
 * Root Application Module - NestJS Clean Architecture
 * Đề tài DT030: Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
 */

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AI_VISION_PORT_TOKEN,
  SP_REPOSITORY_TOKEN,
} from './domain/repositories/sp-repository.interface';
import { AuthUseCases } from './application/use-cases/auth.use-cases';
import { IncidentUseCases } from './application/use-cases/incident.use-cases';
import { GisAnalyticsUseCases } from './application/use-cases/gis-analytics.use-cases';
import { AdminUseCases } from './application/use-cases/admin.use-cases';
import { SqlServerStoredProcedureRepository } from './infrastructure/database/sql-server-sp.repository';
import { FastApiVisionAdapter } from './infrastructure/ai/fastapi-vision.adapter';
import { PiiCryptoService } from './infrastructure/security/pii-crypto.service';
import {
  AdminController,
  AuthController,
  GisAnalyticsController,
  IncidentsController,
} from './presentation/controllers/api.controllers';
import { JwtAuthGuard, RolesGuard } from './presentation/guards/jwt-rbac.guard';
import { GlobalExceptionFilter } from './presentation/filters/global-exception.filter';

const conditionalDatabaseImports =
  process.env.DB_ENABLED === 'true'
    ? [
        TypeOrmModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (configService: ConfigService) => ({
            type: 'mssql' as const,
            host: configService.get<string>('DB_HOST', 'localhost'),
            port: Number(configService.get<number>('DB_PORT', 1433)),
            username: configService.get<string>('DB_USERNAME', 'sa'),
            password: configService.get<string>('DB_PASSWORD', ''),
            database: configService.get<string>(
              'DB_NAME',
              'DT030_UrbanIncidentDB',
            ),
            synchronize: false, // Bắt buộc dùng Stored Procedures SQL Server 2019
            options: {
              encrypt: configService.get<string>('DB_ENCRYPT') === 'true',
              trustServerCertificate: true,
            },
          }),
        }),
      ]
    : [];

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.example'],
    }),
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>(
          'JWT_SECRET',
          'dt030_urban_incident_jwt_secret_key_change_in_production_2026',
        ),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '24h'),
        },
      }),
    }),
    ...conditionalDatabaseImports,
  ],
  controllers: [
    AuthController,
    IncidentsController,
    GisAnalyticsController,
    AdminController,
  ],
  providers: [
    // Security & PII Encryption
    PiiCryptoService,
    // Application Layer Use Cases
    AuthUseCases,
    IncidentUseCases,
    GisAnalyticsUseCases,
    AdminUseCases,
    // Infrastructure Layer Dependency Injection
    {
      provide: SP_REPOSITORY_TOKEN,
      useClass: SqlServerStoredProcedureRepository,
    },
    {
      provide: AI_VISION_PORT_TOKEN,
      useClass: FastApiVisionAdapter,
    },
    // Presentation Layer Global Guards & Filters
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
