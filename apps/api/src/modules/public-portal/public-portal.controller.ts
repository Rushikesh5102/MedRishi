import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { PublicPortalService } from './public-portal.service.js';

@Controller('public')
export class PublicPortalController {
  constructor(private readonly publicPortal: PublicPortalService) {}

  @Get('medicines/search')
  searchMedicines(
    @Query('q') q?: string,
    @Query('type') type?: 'all' | 'brand' | 'salt' | 'manufacturer' | 'barcode',
  ) {
    const safeType =
      type && ['all', 'brand', 'salt', 'manufacturer', 'barcode'].includes(type) ? type : 'all';
    return this.publicPortal.searchMedicines(q ?? '', safeType);
  }

  @Get('medicines/compare')
  comparePacks(@Query('ids') ids?: string) {
    const parsed = (ids ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.publicPortal.comparePacks(parsed);
  }

  @Get('medicines/packs/:packId')
  getPackDetail(@Param('packId', ParseUUIDPipe) packId: string) {
    return this.publicPortal.getPackDetail(packId);
  }

  @Get('medicines/packs/:packId/similar')
  findSimilarMedicines(@Param('packId', ParseUUIDPipe) packId: string) {
    return this.publicPortal.findSimilarMedicines(packId);
  }

  @Get('conditions')
  listConditions(@Query('q') q?: string, @Query('category') category?: string) {
    return this.publicPortal.listConditions(q, category);
  }

  @Get('conditions/:slug')
  getConditionBySlug(@Param('slug') slug: string) {
    return this.publicPortal.getConditionBySlug(slug);
  }

  @Get('safety-notices')
  getSafetyNotices() {
    return this.publicPortal.getSafetyNotices();
  }

  @Get('catalog/stats')
  getCatalogStats() {
    return this.publicPortal.getCatalogStats();
  }
}
