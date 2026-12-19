import mongoose, { Schema } from 'mongoose';
import { randomUUID } from 'node:crypto';

const id = () => randomUUID();
const opts: any = { timestamps: true, versionKey: false, toJSON: { virtuals: true, transform: (_: unknown, ret: Record<string, unknown>) => { delete ret._id; } }, toObject: { virtuals: true } };
const ref = (name: string) => ({ type: String, ref: name, required: true });

const userSchema = new Schema({ _id: { type: String, default: id }, fullName: { type: String, required: true }, username: { type: String, required: true, unique: true, lowercase: true, trim: true }, passwordHash: { type: String, required: true }, role: { type: String, enum: ['ADMIN','USER'], default: 'USER', required: true }, status: { type: String, enum: ['ACTIVE','INACTIVE'], default: 'ACTIVE', required: true }, ledgerVersion: { type: Number, default: 0 }, lastEggLogAt: Date }, opts);
userSchema.index({ role: 1, status: 1 });
const sessionSchema = new Schema({ _id: { type: String, default: id }, userId: ref('User'), tokenHash: { type: String, unique: true, required: true }, rememberMe: { type: Boolean, default: true }, absoluteExpiresAt: { type: Date, required: true }, expiresAt: { type: Date, required: true }, lastUsedAt: { type: Date, required: true }, userAgent: { type: String, default: '' }, ip: { type: String, default: '' } }, { ...opts, timestamps: { createdAt: true, updatedAt: false } });
sessionSchema.index({ userId: 1, expiresAt: 1 }); sessionSchema.index({ expiresAt: 1 });
const rateSchema = new Schema({ _id: { type: String, required: true }, attempts: { type: Number, default: 0 }, expiresAt: { type: Date, required: true } }, { ...opts, timestamps: { createdAt: false, updatedAt: true } }); rateSchema.index({ expiresAt: 1 });
const allocationSchema = new Schema({ _id: { type: String, default: id }, userId: ref('User'), quantity: { type: Number, required: true }, pricePerEgg: Schema.Types.Decimal128, idempotencyKey: String, notes: String, type: { type: String, enum: ['STANDARD','REQUEST_APPROVAL','ADJUSTMENT'], default: 'STANDARD' }, requestId: { type: String, ref: 'EggRequest', unique: true, sparse: true }, allocatedById: ref('User') }, opts);
allocationSchema.index({ userId: 1, createdAt: -1 });
allocationSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
const consumptionSchema = new Schema({ _id: { type: String, default: id }, userId: ref('User'), quantity: { type: Number, required: true }, idempotencyKey: String, notes: String, consumedAt: { type: Date, required: true }, pricePerEgg: { type: Schema.Types.Decimal128, required: true }, totalAmount: { type: Schema.Types.Decimal128, required: true } }, opts);
consumptionSchema.index({ userId: 1, consumedAt: -1 }); consumptionSchema.index({ userId: 1, createdAt: -1 });
consumptionSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
const adjustmentSchema = new Schema({ _id: { type: String, default: id }, consumptionId: ref('EggConsumption'), quantityDelta: { type: Number, required: true }, notes: { type: String, required: true }, adjustedById: ref('User') }, { ...opts, timestamps: { createdAt: true, updatedAt: false } });
adjustmentSchema.index({ consumptionId: 1, createdAt: -1 });
const priceSchema = new Schema({ _id: { type: String, default: id }, pricePerEgg: { type: Schema.Types.Decimal128, required: true }, notes: String, updatedById: ref('User'), effectiveFrom: { type: Date, required: true, default: Date.now }, createdAt: { type: Date, default: Date.now } }, { ...opts, timestamps: false }); priceSchema.index({ effectiveFrom: -1 });
// User payment notices are submitted by the student and are not staff-recorded.
// Only admin-entered receipts have recordedById, so it must remain optional.
const paymentSchema = new Schema({ _id: { type: String, default: id }, userId: ref('User'), amount: { type: Schema.Types.Decimal128, required: true }, paymentDate: { type: Date, required: true }, status: { type: String, enum: ['PENDING','VERIFIED','REJECTED'], default: 'VERIFIED' }, paymentMethod: String, referenceNumber: String, upiUtrHash: String, upiIntentId: { type: String, ref: 'UpiPaymentIntent' }, verificationNotes: String, submittedById: { type: String, ref: 'User' }, verifiedById: { type: String, ref: 'User' }, verifiedAt: Date, idempotencyKey: String, notes: String, recordedById: { type: String, ref: 'User' } }, opts); paymentSchema.index({ userId: 1, paymentDate: -1 }); paymentSchema.index({ status: 1, paymentDate: -1 }); paymentSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true }); paymentSchema.index({ upiUtrHash: 1 }, { unique: true, sparse: true }); paymentSchema.index({ upiIntentId: 1 }, { unique: true, sparse: true });
const upiSettingsSchema = new Schema({ _id: { type: String, default: 'upi' }, vpa: { type: String, required: true }, merchantName: { type: String, required: true }, receiverMobile: String, updatedById: { type: String, ref: 'User', required: true } }, { ...opts, timestamps: true });
const upiIntentSchema = new Schema({ _id: { type: String, default: id }, userId: ref('User'), amount: { type: Schema.Types.Decimal128, required: true }, vpa: { type: String, required: true }, merchantName: { type: String, required: true }, receiverMobile: String, transactionRef: { type: String, required: true, unique: true }, idempotencyKey: String, status: { type: String, enum: ['INITIATED','SUBMITTED','EXPIRED'], default: 'INITIATED', required: true }, expiresAt: { type: Date, required: true }, paymentId: { type: String, ref: 'Payment' } }, opts); upiIntentSchema.index({ userId: 1, status: 1, expiresAt: 1 }); upiIntentSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
const requestSchema = new Schema({ _id: { type: String, default: id }, userId: ref('User'), requestedQuantity: { type: Number, required: true }, approvedQuantity: Number, idempotencyKey: String, notes: String, adminResponse: String, status: { type: String, enum: ['PENDING','APPROVED','REJECTED','CANCELLED'], default: 'PENDING' }, reviewedById: { type: String, ref: 'User' }, reviewedAt: Date }, opts); requestSchema.index({ status: 1, createdAt: -1 }); requestSchema.index({ userId: 1, createdAt: -1 }); requestSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
const auditSchema = new Schema({ _id: { type: String, default: id }, performedById: ref('User'), action: { type: String, required: true }, entityType: { type: String, required: true }, entityId: { type: String, required: true }, details: { type: Schema.Types.Mixed, default: {} } }, { ...opts, timestamps: { createdAt: true, updatedAt: false } }); auditSchema.index({ createdAt: -1 }); auditSchema.index({ entityType: 1, entityId: 1 });

function model(name: string, schema: Schema) {
  const existing = mongoose.models[name];
  // Next.js keeps Mongoose's model registry alive across development HMR. If
  // Payment was compiled from the older schema, reusing it preserves the old
  // required validator even after recordedById becomes optional in this file.
  if (name === 'Payment' && existing && (
    existing.schema.path('recordedById')?.isRequired ||
    !existing.schema.path('upiUtrHash') ||
    !existing.schema.path('upiIntentId')
  )) {
    mongoose.deleteModel(name);
  }
  if (name === 'UpiSettings' && existing && !existing.schema.path('receiverMobile')) mongoose.deleteModel(name);
  if (name === 'UpiPaymentIntent' && existing && !existing.schema.path('receiverMobile')) mongoose.deleteModel(name);
  return mongoose.models[name] ?? mongoose.model(name, schema);
}
export const User = model('User', userSchema);
export const Session = model('Session', sessionSchema);
export const AuthRateLimit = model('AuthRateLimit', rateSchema);
export const EggAllocation = model('EggAllocation', allocationSchema);
export const EggConsumption = model('EggConsumption', consumptionSchema);
export const EggConsumptionAdjustment = model('EggConsumptionAdjustment', adjustmentSchema);
export const EggPriceHistory = model('EggPriceHistory', priceSchema);
export const Payment = model('Payment', paymentSchema);
export const UpiSettings = model('UpiSettings', upiSettingsSchema);
export const UpiPaymentIntent = model('UpiPaymentIntent', upiIntentSchema);
export const EggRequest = model('EggRequest', requestSchema);
export const AuditLog = model('AuditLog', auditSchema);

export const db = { user: User, session: Session, authRateLimit: AuthRateLimit, eggAllocation: EggAllocation, eggConsumption: EggConsumption, eggConsumptionAdjustment: EggConsumptionAdjustment, eggPriceHistory: EggPriceHistory, payment: Payment, upiSettings: UpiSettings, upiPaymentIntent: UpiPaymentIntent, eggRequest: EggRequest, auditLog: AuditLog };
