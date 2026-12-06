import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {PrismaClient} from '../src/generated/prisma/client';
import {createMySqlAdapter} from '../src/lib/db-adapter';
const db=new PrismaClient({adapter:createMySqlAdapter()});
async function main(){const username=process.env.ADMIN_USERNAME?.trim().toLowerCase();const password=process.env.ADMIN_PASSWORD;const fullName=process.env.ADMIN_FULL_NAME?.trim()||'Yolk’s On You Administrator';if(!username||!password||password.length<12)throw new Error('Set ADMIN_USERNAME and ADMIN_PASSWORD (minimum 12 characters) in .env before seeding.');const existing=await db.user.findUnique({where:{username}});if(existing){if(existing.role!=='ADMIN')throw new Error('The configured administrator username belongs to a non-admin account.');console.log(`Admin ${username} already exists; leaving it unchanged.`);return;}await db.user.create({data:{username,fullName,passwordHash:await bcrypt.hash(password,12),role:'ADMIN'}});console.log(`Created administrator ${username}.`)}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
