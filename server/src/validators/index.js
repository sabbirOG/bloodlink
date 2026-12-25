const { z } = require("zod");
const { groups, today } = require("../utils/domain");
const text = (max = 120) => z.string().trim().min(2).max(max),
  phone = z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ()-]{7,19}$/, "Enter a valid phone number");
const date = z.iso.date(),
  past = date.refine((v) => v <= today(), "Date cannot be in the future"),
  future = date.refine((v) => v >= today(), "Date cannot be in the past");
const password = z
  .string()
  .min(10)
  .max(72)
  .refine(
    (v) => Buffer.byteLength(v, "utf8") <= 72,
    "Password must be at most 72 UTF-8 bytes",
  );
const base = {
  name: text(),
  email: z
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  phone,
  district: text(80),
};
const register = z
  .object({
    ...base,
    password,
    role: z.enum(["donor", "requester", "organizer"]),
    blood_group: z.enum(groups).optional(),
    last_donation_date: past.nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.role === "donor" && !v.blood_group)
      ctx.addIssue({
        code: "custom",
        path: ["blood_group"],
        message: "Blood group is required for donors",
      });
  });
const login = z
  .object({
    email: z.email().transform((v) => v.toLowerCase()),
    password: z.string().max(200),
  })
  .strict();
const profile = z
    .object({ name: base.name, phone, district: base.district })
    .strict(),
  changePassword = z
    .object({ current_password: z.string().max(200), new_password: password })
    .strict();
const resetPassword = z.object({ new_password: password }).strict(),
  donorRecord = z
    .object({
      blood_group: z.enum(groups),
      last_donation_date: past.nullable(),
      available: z.boolean(),
    })
    .strict();
const request = z
  .object({
    patient_name: text(),
    blood_group: z.enum(groups),
    bags: z.number().int().min(1).max(100),
    hospital_name: text(160),
    hospital_address: text(300),
    district: text(80),
    required_date: future,
    contact_phone: phone,
    description: z.string().trim().max(3000).default(""),
    urgency: z.enum(["normal", "urgent", "critical"]),
  })
  .strict();
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must use HH:MM");
const camp = z
  .object({
    name: text(160),
    description: z.string().trim().max(3000).default(""),
    venue: text(240),
    district: text(80),
    date: future,
    start_time: time,
    end_time: time,
  })
  .strict()
  .refine(
    (v) => v.end_time > v.start_time,
    "End time must be after start time",
  );
const slot = z
  .object({
    start_time: time,
    end_time: time,
    capacity: z.number().int().min(1).max(1000),
  })
  .strict()
  .refine(
    (v) => v.end_time > v.start_time,
    "End time must be after start time",
  );
const confirmation = z.object({ donation_date: past }).strict(),
  attendance = z
    .object({
      attended: z.boolean(),
      donated: z.boolean(),
      donation_date: past.optional(),
    })
    .strict()
    .refine(
      (v) => !v.donated || (v.attended && !!v.donation_date),
      "Donation requires attendance and a donation date",
    );
const response = z
    .object({ status: z.enum(["pending", "accepted", "declined"]) })
    .strict(),
  uuid = z.uuid();
function paging(q) {
  return z
    .object({
      page: z.coerce.number().int().min(1).max(100000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .parse(q);
}
function filters(q) {
  return z
    .object({
      q: z.string().max(120).optional(),
      district: z.string().max(80).optional(),
      blood_group: z.enum(groups).optional(),
      role: z.enum(["donor", "requester", "organizer", "admin"]).optional(),
      status: z
        .enum([
          "pending",
          "verified",
          "in_progress",
          "completed",
          "closed",
          "rejected",
          "upcoming",
          "cancelled",
        ])
        .optional(),
      date: date.optional(),
      mine: z.enum(["true", "false"]).optional(),
      urgency: z.enum(["normal", "urgent", "critical"]).optional(),
      scope: z.enum(["open", "overdue"]).optional(),
      active: z.enum(["true", "false"]).optional(),
      eligible: z.enum(["true", "false"]).optional(),
      available: z.enum(["true", "false"]).optional(),
    })
    .parse(q);
}
module.exports = {
  register,
  login,
  profile,
  changePassword,
  resetPassword,
  donorRecord,
  request,
  camp,
  slot,
  confirmation,
  attendance,
  response,
  paging,
  filters,
  uuid,
  z,
};
