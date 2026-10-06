import { Module } from '@nestjs/common';
import { InsightsController } from './insights.controller';
import { InsightsService } from './insights.service';
import { WorkforceHistoryService } from './workforce-history.service';
import { WorkforceInsightsService } from './workforce-insights.service';

@Module({
  controllers: [InsightsController],
  providers: [InsightsService, WorkforceHistoryService, WorkforceInsightsService],
  exports: [WorkforceHistoryService],
})
export class InsightsModule {}
