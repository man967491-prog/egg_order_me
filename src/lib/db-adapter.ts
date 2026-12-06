import { PrismaMariaDb } from '@prisma/adapter-mariadb';

export function createMySqlAdapter(){
  const rawUrl=process.env.DATABASE_URL;
  if(!rawUrl)throw new Error('Set DATABASE_URL in .env before accessing the database.');
  const url=new URL(rawUrl);
  const database=decodeURIComponent(url.pathname.slice(1));
  if(url.protocol!=='mysql:'||database!=='eggtrack')throw new Error('DATABASE_URL must point to the MySQL eggtrack database.');
  return new PrismaMariaDb({
    host:url.hostname,
    port:Number(url.port||3306),
    user:decodeURIComponent(url.username),
    password:decodeURIComponent(url.password),
    database,
    connectionLimit:5,
    connectTimeout:5_000,
  });
}
