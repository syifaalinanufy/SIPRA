import { success, asyncHandler } from '../../utils/response.js';
import * as laporanService from './laporan.service.js';

export const getRekapAset = asyncHandler(async (req, res) => {
  const data = await laporanService.rekapAset(req.opdScope);
  return success(res, data);
});

export const getTingkatPemakaian = asyncHandler(async (req, res) => {
  const data = await laporanService.tingkatPemakaian(req.opdScope);
  return success(res, data);
});
