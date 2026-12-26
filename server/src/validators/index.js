const { z } = require("zod");
const { groups, today, daysFromToday } = require("../utils/domain");
const { districtName } = require("../utils/districts");
const text = (max = 120) =>
  z
    .string("Fill in this field")
    .trim()
    .min(2, "Enter at least 2 characters")
    .max(max, "Use at most " + max + " characters");
// Bangladeshi mobile and landline numbers, saved as plain digits: "+880 1712-345678" becomes "01712345678".
const phone = z
  .string()
  .max(40)
  .transform((v) => v.replace(/[\s().-]/g, "").replace(/^(?:\+|00)?880?(?=[1-9])/, "0"))
  .pipe(
    z
      .string()
      .regex(
        /^0(?:1[3-9]\d{8}|[2-9]\d{6,9})$/,
        "Enter a Bangladeshi phone number, for example 01712345678",
      ),
  );
const district = z
  .string()
  .trim()
  .max(80)
  .transform((v, ctx) => {
    const name = districtName(v);
    if (name) return name;
    ctx.addIssue({ code: "custom", message: "Choose one of the 64 districts, for example Dhaka" });
    return z.NEVER;
  });
// The outer limits catch mistyped years.
const date = z.iso.date("Choose a date"),
  past = date
    .refine((v) => v <= today(), "Date cannot be in the future")
    .refine((v) => v >= "1950-01-01", "Check the year"),
  future = date
    .refine((v) => v >= today(), "Date cannot be in the past")
    .refine((v) => v <= daysFromToday(365), "Date must be within one year");
const password = z
  .string("Enter a password")
  .min(10, "Use at least 10 characters")
  .max(72, "Use at most 72 characters")
  .refine(
    (v) => Buffer.byteLength(v, "utf8") <= 72,
    "Password must be at most 72 UTF-8 bytes",
  );
const base = {
  name: text(),
  email: z
    .email("Enter a valid email address")
    .max(254, "This email address is too long")
    .transform((v) => v.toLowerCase()),
  phone,
  district,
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
    email: z.email("Enter a valid email address").transform((v) => v.toLowerCase()),
    password: z.string("Enter your password").max(200, "This password is too long"),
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
    bags: z.number().int("Use a whole number").min(1, "At least 1 bag").max(100, "At most 100 bags"),
    hospital_name: text(160),
    hospital_address: text(300),
    district,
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
    district,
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
    capacity: z.number().int("Use a whole number").min(1, "At least 1 place").max(1000, "At most 1000 places"),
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
// updated_at of the version the admin was reading, so an edit in between is noticed.
const decision = z.object({ seen: z.string().max(40).optional() }).strict();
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
      q: z.string().trim().max(120).optional(),
      district: z.string().trim().max(80).transform((v) => districtName(v) || v).optional(),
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
      verification: z.enum(["pending", "verified", "rejected"]).optional(),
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
  decision,
  response,
  paging,
  filters,
  uuid,
  z,
};
