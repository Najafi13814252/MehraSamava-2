import { z } from "zod";

export const sendOtpSchema = z.object({
    name: z.string()
        .trim()
        .min(2, "نام باید حداقل ۲ کاراکتر باشد")
        .max(50)
        .optional(),

    mobile: z.string()
        .trim()
        .regex(/^09\d{9}$/, "شماره موبایل معتبر نیست"),
});

export const checkMobileSchema = z.object({
    mobile: z.string()
        .trim()
        .regex(/^09\d{9}$/, "شماره موبایل معتبر نیست"),
});

export const verifyOtpSchema = z.object({
    mobile: z.string()
        .regex(/^09\d{9}$/, "شماره موبایل معتبر نیست"),

    code: z.string()
        .regex(/^\d{6}$/, "کد تایید باید ۶ رقم باشد"),
});
