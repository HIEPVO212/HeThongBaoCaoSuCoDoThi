/**
 * NestJS Entrypoint - DT030 Urban Infrastructure Incident Reporting & Risk Warning System
 */

import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('DT030-Backend');
  const app = await NestFactory.create(AppModule);

  // Tăng giới hạn payload JSON cho ảnh Base64 từ Camera Mobile/Web
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  app.enableCors({
    origin: true,
    credentials: true,
  });

  // Tuân thủ Skill.md: Validate dữ liệu đầu vào sử dụng class-validator và class-transformer
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  const configService = app.get(ConfigService);
  const port = Number(configService.get<number>('PORT', 4030));

  await app.listen(port);
  logger.log(
    `Backend API đang chạy tại http://localhost:${port}`,
  );
}

bootstrap();
