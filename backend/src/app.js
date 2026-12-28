import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import opdRoutes from './modules/master-data/opd.routes.js';
import kategoriRoutes from './modules/master-data/kategori.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

app.use(helmet());
app.use(cors()); // saat produksi, batasi origin ke domain frontend SIPRA
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'success', data: { message: 'SIPRA API hidup' } }));

// Modul 1: Master data (OPD, Kategori, Jam Operasional)
app.use('/api/opd', opdRoutes);
app.use('/api/kategori', kategoriRoutes);
// Tambahkan modul lain di sini seiring progres, contoh:
// app.use('/api/kategori', kategoriRoutes);
// app.use('/api/aset', asetRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
