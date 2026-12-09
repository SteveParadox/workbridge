"use client";

import { submitForm } from "@/lib/submit-form";

import { FormEvent, useRef, useState } from "react";
import { validStaffCount, validStaffDate } from "@/lib/staff-validation.mjs";
import { Send } from "lucide-react";
import { SelectField, TextAreaField, TextField } from "@/components/FormFields";
import { services } from "@/lib/content";

type StaffForm = {
  fullName: string;
  companyName: string;
  phone: string;
  email: string;
  location: string;
  role: string;
  count: string;
  startDate: string;
  requirements: string;
};

const initialValues: StaffForm = {
  fullName: "",
  companyName: "",
  phone: "",
  email: "",
  location: "",
  role: "",
  count: "",
  startDate: "",
  requirements: ""
};

const roleOptions = [
  ...services.map((service) => service.title),
  "Accountant",
  "Administrative Assistant",
  "Architect",
  "Business Development Manager",
  "Civil Engineer",
  "Compliance Officer",
  "Content Writer",
  "Customer Success Manager",
  "Customer Support Specialist",
  "Data Analyst",
  "Digital Marketing Specialist",
  "Electrical Engineer",
  "Executive Assistant",
  "Financial Analyst",
  "Human Resources Officer",
  "IT Support Specialist",
  "Legal Assistant",
  "Logistics Coordinator",
  "Mechanical Engineer",
  "Nurse",
  "Operations Manager",
  "Pharmacist",
  "Procurement Officer",
  "Product Manager",
  "Project Manager",
  "Public Relations Officer",
  "Recruiter",
  "Sales Executive",
  "Sales Manager",
  "Social Media Manager",
  "Software Engineer",
  "Supply Chain Manager",
  "Teacher",
  "UX Designer"
];

export function StaffRequestForm() {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof StaffForm, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const locked = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");

  function update(name: keyof StaffForm, value: string) {
    if (locked.current || submitted) return;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setSubmitted(false);
    setSubmitError("");
  }

  function validate() {
    const nextErrors: Partial<Record<keyof StaffForm, string>> = {};
    if (!values.fullName.trim()) nextErrors.fullName = "Enter your full name.";
    if (!values.companyName.trim()) nextErrors.companyName = "Enter your company name.";
    if (!values.phone.trim()) nextErrors.phone = "Enter a phone number.";
    if (!values.email.trim()) nextErrors.email = "Enter an email address.";
    if (values.email && !/^\S+@\S+\.\S+$/.test(values.email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!values.location.trim()) nextErrors.location = "Enter the company location.";
    if (!values.role.trim()) nextErrors.role = "Select or enter the role needed.";
    if (!values.count.trim()) nextErrors.count = "Enter the number of staff required.";
    else if (!validStaffCount(values.count.trim())) nextErrors.count = "Enter a whole number from 1 to 999999.";
    if (!validStaffDate(values.startDate)) nextErrors.startDate = "Select a valid preferred start date.";
    return nextErrors;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || submitted) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    locked.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      await submitForm("staff", values);
      setSubmitted(true);
    } catch (error) {
      locked.current = false;
      setSubmitError(error instanceof Error ? error.message : "Unable to send your details. Please contact us directly.");
    } finally {
      // Keep the synchronous guard locked after success, even before React renders.
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid min-w-0 w-full grid-cols-1 gap-5" noValidate>
      <fieldset disabled={submitting || submitted} className="grid min-w-0 grid-cols-1 gap-5">
      <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
        <TextField
          label="Full Name"
          value={values.fullName}
          onChange={(event) => update("fullName", event.target.value)}
          error={errors.fullName}
          autoComplete="name"
        />
        <TextField
          label="Company Name"
          value={values.companyName}
          onChange={(event) => update("companyName", event.target.value)}
          error={errors.companyName}
          autoComplete="organization"
        />
        <TextField
          label="Phone Number"
          value={values.phone}
          onChange={(event) => update("phone", event.target.value)}
          error={errors.phone}
          autoComplete="tel"
        />
        <TextField
          label="Email Address"
          type="email"
          value={values.email}
          onChange={(event) => update("email", event.target.value)}
          error={errors.email}
          autoComplete="email"
        />
        <TextField
          label="Company Location"
          value={values.location}
          onChange={(event) => update("location", event.target.value)}
          error={errors.location}
          autoComplete="street-address"
        />
        <SelectField
          label="Position / Role Needed"
          value={values.role}
          onChange={(event) => update("role", event.target.value)}
          error={errors.role}
        >
          <option value="">Select a role</option>
          {roleOptions.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Number of Staff Required"
          type="number"
          min="1"
          max="999999"
          step="1"
          value={values.count}
          onChange={(event) => update("count", event.target.value)}
          error={errors.count}
        />
        <TextField
          label="Preferred Start Date"
          type="date"
          value={values.startDate}
          onChange={(event) => update("startDate", event.target.value)}
          error={errors.startDate}
        />
      </div>
      <TextAreaField
        label="Additional Requirements"
        value={values.requirements}
        onChange={(event) => update("requirements", event.target.value)}
        placeholder="Tell us about shift type, location details, experience expectations, or any special requirements."
      />

      </fieldset>
      <p className="text-sm leading-6 text-muted">
        Your details will be stored by WorkBridge and sent to its recruitment team through its email provider to respond to your staffing request.
      </p>
      {submitError ? <p role="alert" className="rounded-md bg-red-50 p-4 text-sm text-red-800">{submitError}</p> : null}

      {submitted ? (
        <div
          role="status"
          className="rounded-md border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800"
        >
          Your staffing request has been received. Thank you for contacting us.
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting || submitted}
        className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-navy px-6 text-sm font-bold text-white shadow-soft transition hover:bg-navy-deep disabled:cursor-not-allowed disabled:opacity-70 md:w-fit"
      >
        <Send aria-hidden="true" className="h-4 w-4" />
        {submitting ? "Sending..." : submitted ? "Received" : "Submit Staff Request"}
      </button>
    </form>
  );
}
