import { success, asyncHandler } from '../../utils/response.js';
import * as akunService from './akun.service.js';

export const me = asyncHandler(async (req, res) => {
  const data = await akunService.getProfil(req.user);
  return success(res, data);
});
