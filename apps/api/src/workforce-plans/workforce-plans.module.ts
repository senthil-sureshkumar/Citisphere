import { Module } from '@nestjs/common';
import { InsightsModule } from '../insights/insights.module';
import { WorkforcePlansController } from './workforce-plans.controller';
import { WorkforcePlansService } from './workforce-plans.service';

@Module({
  imports: [InsightsModule],
  controllers: [WorkforcePlansController],
  providers: [WorkforcePlansService],
})
export class WorkforcePlansModule {}
