"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { differenceInCalendarDays, format, parseISO } from "date-fns"
import { Check, ChevronsUpDown, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { DateRangePicker, type DateRange } from "@/components/date-range-picker"

type PropertyOption = {
  slug: string
  name: string
  city: string | null
  state: string | null
}

type GuestOption = {
  id: string
  fullName: string
  phone: string
  email: string | null
}

type CreateBookingFormProps = {
  properties: PropertyOption[]
  recentGuests: GuestOption[]
  action: (formData: FormData) => void
  defaultValues?: Partial<{
    propertySlug: string
    checkIn: string
    checkOut: string
    inquiryId: string
  }>
  errorMessage?: string | null
}

const bookingSchema = z
  .object({
    propertySlug: z.string().min(1, "Choose a property"),
    checkIn: z.string().min(1, "Choose check-in date"),
    checkOut: z.string().min(1, "Choose check-out date"),
    adultsCount: z.number().int().min(1, "At least one adult is required"),
    childrenCount: z.number().int().min(0, "Cannot be negative"),
    guestFullName: z.string().trim().min(1, "Guest name is required"),
    guestPhone: z.string().trim().min(1, "Guest phone is required"),
    guestWhatsapp: z.string().optional(),
    guestEmail: z.union([z.literal(""), z.string().email("Enter a valid email")]).optional(),
    guestAddress: z.string().optional(),
    guestCity: z.string().optional(),
    guestState: z.string().optional(),
    guestCountry: z.string().optional(),
    accommodationAmount: z.number().min(0, "Cannot be negative"),
    discountAmount: z.number().min(0, "Cannot be negative"),
    additionalCharges: z.number().min(0, "Cannot be negative"),
    securityDeposit: z.number().min(0, "Cannot be negative"),
    advanceReceived: z.number().min(0, "Cannot be negative"),
    paymentDate: z.string().optional(),
    paymentMethod: z.string(),
    paymentReferenceId: z.string().optional(),
    paymentNotes: z.string().optional(),
    bookingSource: z.string().min(1, "Choose a booking source"),
    internalNotes: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.checkIn && values.checkOut) {
      const start = parseISO(values.checkIn)
      const end = parseISO(values.checkOut)
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end <= start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["checkOut"],
          message: "Check-out must be after check-in",
        })
      }
    }
    const finalAmount =
      values.accommodationAmount - values.discountAmount + values.additionalCharges
    if (finalAmount < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountAmount"],
        message: "Discount cannot exceed accommodation plus additional charges",
      })
    }
  })

type BookingValues = z.infer<typeof bookingSchema>

const defaultFormValues: BookingValues = {
  propertySlug: "",
  checkIn: "",
  checkOut: "",
  adultsCount: 1,
  childrenCount: 0,
  guestFullName: "",
  guestPhone: "",
  guestWhatsapp: "",
  guestEmail: "",
  guestAddress: "",
  guestCity: "",
  guestState: "",
  guestCountry: "India",
  accommodationAmount: 0,
  discountAmount: 0,
  additionalCharges: 0,
  securityDeposit: 0,
  advanceReceived: 0,
  paymentDate: "",
  paymentMethod: "upi",
  paymentReferenceId: "",
  paymentNotes: "",
  bookingSource: "direct",
  internalNotes: "",
}

function rupeesToPaise(value: number) {
  return Math.round(value * 100)
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value)
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1 text-xs text-destructive">{message}</p>
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={htmlFor} className="admin-label">
        {label}
      </Label>
      {children}
      <FieldError message={error} />
    </div>
  )
}

function PropertyCombobox({
  properties,
  value,
  onChange,
}: {
  properties: PropertyOption[]
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const selected = properties.find((property) => property.slug === value)
  const filtered = properties.filter((property) =>
    `${property.name} ${property.city ?? ""} ${property.state ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase())
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full justify-between font-normal"
            aria-label="Choose property"
          >
            <span className="truncate text-left">
              {selected
                ? `${selected.name}${selected.city ? ` · ${selected.city}` : ""}`
                : "Search and choose a property"}
            </span>
            <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent className="w-[var(--anchor-width)] min-w-72 p-2" align="start">
        <div className="relative mb-2">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search property or city..."
            className="pl-8"
          />
        </div>
        <div className="max-h-60 overflow-y-auto">
          {filtered.length ? (
            filtered.map((property) => (
              <button
                key={property.slug}
                type="button"
                className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onChange(property.slug)
                  setOpen(false)
                  setQuery("")
                }}
              >
                <span>
                  <span className="block font-medium">{property.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[property.city, property.state].filter(Boolean).join(", ")}
                  </span>
                </span>
                {value === property.slug && <Check className="size-4 text-primary" />}
              </button>
            ))
          ) : (
            <p className="px-2.5 py-4 text-center text-sm text-muted-foreground">
              No properties found.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function GuestCombobox({
  guests,
  onPick,
}: {
  guests: GuestOption[]
  onPick: (guest: GuestOption) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const filtered = guests.filter((guest) =>
    `${guest.fullName} ${guest.phone}`.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full justify-between font-normal"
          >
            <span className="truncate">Find an existing guest</span>
            <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent className="w-[var(--anchor-width)] min-w-72 p-2" align="start">
        <div className="relative mb-2">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name or phone..."
            className="pl-8"
          />
        </div>
        <div className="max-h-60 overflow-y-auto">
          {filtered.length ? (
            filtered.map((guest) => (
              <button
                key={guest.id}
                type="button"
                className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onPick(guest)
                  setOpen(false)
                  setQuery("")
                }}
              >
                <span>
                  <span className="block font-medium">{guest.fullName}</span>
                  <span className="text-xs text-muted-foreground">{guest.phone}</span>
                </span>
              </button>
            ))
          ) : (
            <p className="px-2.5 py-4 text-center text-sm text-muted-foreground">
              No recent guests found.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function CreateBookingForm({
  properties,
  recentGuests,
  action,
  defaultValues,
  errorMessage,
}: CreateBookingFormProps) {
  const formRef = React.useRef<HTMLFormElement>(null)
  const nativeSubmitRef = React.useRef(false)
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(() => {
    const from = defaultValues?.checkIn ? parseISO(defaultValues.checkIn) : undefined
    const to = defaultValues?.checkOut ? parseISO(defaultValues.checkOut) : undefined
    return { from, to }
  })

  const form = useForm<BookingValues>({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      ...defaultFormValues,
      propertySlug: defaultValues?.propertySlug ?? "",
      checkIn: defaultValues?.checkIn ?? "",
      checkOut: defaultValues?.checkOut ?? "",
    },
    mode: "onBlur",
  })

  const values = form.watch()
  const adultsCount = Number(values.adultsCount || 0)
  const childrenCount = Number(values.childrenCount || 0)
  const totalGuests = adultsCount + childrenCount
  const nights =
    values.checkIn && values.checkOut
      ? Math.max(0, differenceInCalendarDays(parseISO(values.checkOut), parseISO(values.checkIn)))
      : 0

  const accommodation = Number(values.accommodationAmount || 0)
  const discount = Number(values.discountAmount || 0)
  const additionalCharges = Number(values.additionalCharges || 0)
  const advance = Number(values.advanceReceived || 0)
  const finalAmount = accommodation - discount + additionalCharges
  const finalAmountPaise = rupeesToPaise(finalAmount)
  const remainingBalancePaise = finalAmountPaise - rupeesToPaise(advance)
  const remainingBalance = remainingBalancePaise / 100

  React.useEffect(() => {
    form.setValue("checkIn", dateRange?.from ? format(dateRange.from, "yyyy-MM-dd") : "", {
      shouldValidate: true,
    })
    form.setValue("checkOut", dateRange?.to ? format(dateRange.to, "yyyy-MM-dd") : "", {
      shouldValidate: true,
    })
  }, [dateRange, form])

  const submitThroughServerAction = (event: React.FormEvent<HTMLFormElement>) => {
    if (nativeSubmitRef.current) {
      nativeSubmitRef.current = false
      return
    }
    event.preventDefault()
    void form.handleSubmit(
      () => {
        nativeSubmitRef.current = true
        formRef.current?.requestSubmit()
      },
      () => {
        const firstError = document.querySelector<HTMLElement>(
          '[aria-invalid="true"], .field-error'
        )
        firstError?.focus()
      }
    )()
  }

  const errors = form.formState.errors

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={submitThroughServerAction}
      className="space-y-5 pb-24"
    >
      {defaultValues?.inquiryId ? (
        <input type="hidden" name="inquiryId" value={defaultValues.inquiryId} />
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#B84A45]/30 bg-[#F6D8D4] px-4 py-3 text-sm text-[#8F3733]"
        >
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {/* 1. Property & Dates */}
      <Card>
        <CardContent className="space-y-4">
          <h2 className="admin-card-title">Property &amp; Dates</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Property" htmlFor="propertySlug" error={errors.propertySlug?.message}>
              <input type="hidden" {...form.register("propertySlug")} />
              <PropertyCombobox
                properties={properties}
                value={values.propertySlug}
                onChange={(value) =>
                  form.setValue("propertySlug", value, { shouldDirty: true, shouldValidate: true })
                }
              />
            </Field>
            <Field label="Stay dates" htmlFor="checkIn" error={errors.checkIn?.message || errors.checkOut?.message}>
              <DateRangePicker value={dateRange} onChange={setDateRange} compactTrigger />
              <input type="hidden" {...form.register("checkIn")} />
              <input type="hidden" {...form.register("checkOut")} />
              <p className="text-xs text-muted-foreground">
                {nights > 0 ? `${nights} night${nights === 1 ? "" : "s"}` : "Select check-in and check-out"}
              </p>
            </Field>
            <Field label="Adults" htmlFor="adultsCount" error={errors.adultsCount?.message}>
              <Input
                id="adultsCount"
                type="number"
                min={1}
                step={1}
                {...form.register("adultsCount", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Children" htmlFor="childrenCount" error={errors.childrenCount?.message}>
              <Input
                id="childrenCount"
                type="number"
                min={0}
                step={1}
                {...form.register("childrenCount", { valueAsNumber: true })}
              />
            </Field>
          </div>
          <input type="hidden" name="guestsCount" value={totalGuests} />
          <p className="text-sm font-medium text-muted-foreground">Total guests: {totalGuests}</p>
        </CardContent>
      </Card>

      {/* 2. Guest Details */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="admin-card-title">Guest Details</h2>
            <div className="w-full sm:w-64">
              <GuestCombobox
                guests={recentGuests}
                onPick={(guest) => {
                  form.setValue("guestFullName", guest.fullName, { shouldDirty: true, shouldValidate: true })
                  form.setValue("guestPhone", guest.phone, { shouldDirty: true, shouldValidate: true })
                  form.setValue("guestEmail", guest.email ?? "", { shouldDirty: true, shouldValidate: true })
                }}
              />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Full name *" htmlFor="guestFullName" error={errors.guestFullName?.message}>
              <Input id="guestFullName" placeholder="Guest full name" {...form.register("guestFullName")} />
            </Field>
            <Field label="Phone *" htmlFor="guestPhone" error={errors.guestPhone?.message}>
              <Input id="guestPhone" type="tel" placeholder="Phone number" {...form.register("guestPhone")} />
            </Field>
            <Field label="WhatsApp" htmlFor="guestWhatsapp" error={errors.guestWhatsapp?.message}>
              <Input id="guestWhatsapp" type="tel" placeholder="WhatsApp number (if different)" {...form.register("guestWhatsapp")} />
            </Field>
            <Field label="Email" htmlFor="guestEmail" error={errors.guestEmail?.message}>
              <Input id="guestEmail" type="email" placeholder="Email address" {...form.register("guestEmail")} />
            </Field>
            <Field label="Address" htmlFor="guestAddress">
              <Input id="guestAddress" {...form.register("guestAddress")} />
            </Field>
            <Field label="City" htmlFor="guestCity">
              <Input id="guestCity" {...form.register("guestCity")} />
            </Field>
            <Field label="State" htmlFor="guestState">
              <Input id="guestState" {...form.register("guestState")} />
            </Field>
            <Field label="Country" htmlFor="guestCountry">
              <Input id="guestCountry" {...form.register("guestCountry")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* 3. Pricing */}
      <Card>
        <CardContent className="space-y-4">
          <h2 className="admin-card-title">Pricing</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Accommodation amount (₹)" htmlFor="accommodationAmount" error={errors.accommodationAmount?.message}>
              <Input id="accommodationAmount" type="number" min={0} step="0.01" {...form.register("accommodationAmount", { valueAsNumber: true })} />
            </Field>
            <Field label="Discount (₹)" htmlFor="discountAmount" error={errors.discountAmount?.message}>
              <Input id="discountAmount" type="number" min={0} step="0.01" {...form.register("discountAmount", { valueAsNumber: true })} />
            </Field>
            <Field label="Additional charges (₹)" htmlFor="additionalCharges" error={errors.additionalCharges?.message}>
              <Input id="additionalCharges" type="number" min={0} step="0.01" {...form.register("additionalCharges", { valueAsNumber: true })} />
            </Field>
            <Field label="Security deposit (₹)" htmlFor="securityDeposit" error={errors.securityDeposit?.message}>
              <Input id="securityDeposit" type="number" min={0} step="0.01" {...form.register("securityDeposit", { valueAsNumber: true })} />
            </Field>
            <Field label="Advance received (₹)" htmlFor="advanceReceived" error={errors.advanceReceived?.message}>
              <Input id="advanceReceived" type="number" min={0} step="0.01" {...form.register("advanceReceived", { valueAsNumber: true })} />
            </Field>
          </div>
          {finalAmount < 0 ? (
            <p className="text-xs text-destructive">Discount cannot exceed accommodation plus additional charges.</p>
          ) : null}
          <div className="grid gap-3 rounded-xl bg-muted/50 p-4 sm:grid-cols-2">
            <div>
              <p className="admin-label">Final Booking Amount</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{money(finalAmount)}</p>
            </div>
            <div>
              <p className="admin-label">Remaining Balance</p>
              <p className={`mt-1 inline-flex rounded-full px-3 py-1 text-lg font-semibold tabular-nums ${remainingBalancePaise <= 0 ? "bg-[#D8E9DD] text-[#3E6B4C]" : "bg-[#F5E3CC] text-[#B36B1E]"}`}>
                {money(remainingBalance)}
              </p>
            </div>
          </div>
          <input type="hidden" name="finalBookingAmountPaise" value={finalAmountPaise} />
          <input type="hidden" name="remainingBalancePaise" value={remainingBalancePaise} />
        </CardContent>
      </Card>

      {/* 4. Payment */}
      <Card>
        <CardContent className="space-y-4">
          <h2 className="admin-card-title">Payment</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Payment date" htmlFor="paymentDate" error={errors.paymentDate?.message}>
              <Input id="paymentDate" type="date" {...form.register("paymentDate")} />
            </Field>
            <Field label="Payment method" htmlFor="paymentMethod" error={errors.paymentMethod?.message}>
              <Select
                value={values.paymentMethod}
                onValueChange={(value) => form.setValue("paymentMethod", value ?? "", { shouldDirty: true })}
              >
                <SelectTrigger id="paymentMethod" className="w-full">
                  <SelectValue placeholder="Choose payment method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="payment_gateway">Payment Gateway</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <input type="hidden" name="paymentMethod" value={values.paymentMethod} />
            </Field>
            <Field label="Payment reference ID" htmlFor="paymentReferenceId">
              <Input id="paymentReferenceId" {...form.register("paymentReferenceId")} />
            </Field>
            <Field label="Payment notes (internal)" htmlFor="paymentNotes">
              <Input id="paymentNotes" {...form.register("paymentNotes")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* 5. Source */}
      <Card>
        <CardContent className="space-y-4">
          <h2 className="admin-card-title">Source</h2>
          <Field label="Booking source" htmlFor="bookingSource" error={errors.bookingSource?.message}>
            <Select
              value={values.bookingSource}
              onValueChange={(value) => form.setValue("bookingSource", value ?? "", { shouldDirty: true, shouldValidate: true })}
            >
              <SelectTrigger id="bookingSource" className="w-full md:max-w-md">
                <SelectValue placeholder="Choose booking source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="direct">Direct</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="instagram">Instagram</SelectItem>
                <SelectItem value="phone_call">Phone Call</SelectItem>
                <SelectItem value="referral">Referral</SelectItem>
                <SelectItem value="repeat_guest">Repeat Guest</SelectItem>
                <SelectItem value="airbnb">Airbnb</SelectItem>
                <SelectItem value="booking_com">Booking.com</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            <input type="hidden" name="bookingSource" value={values.bookingSource} />
          </Field>
        </CardContent>
      </Card>

      {/* 6. Internal Notes */}
      <Card>
        <CardContent className="space-y-4">
          <h2 className="admin-card-title">Internal Notes</h2>
          <Field label="Internal only — never shown to guest" htmlFor="internalNotes" error={errors.internalNotes?.message}>
            <Textarea
              id="internalNotes"
              rows={4}
              placeholder="Add operational notes for the team..."
              {...form.register("internalNotes")}
            />
          </Field>
        </CardContent>
      </Card>

      <div className="sticky bottom-3 z-10 flex flex-col gap-4 rounded-xl border border-border bg-background/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div>
            <p className="admin-label">Final amount</p>
            <p className="text-lg font-semibold tabular-nums">{money(finalAmount)}</p>
          </div>
          <div>
            <p className="admin-label">Balance due</p>
            <p className={`text-lg font-semibold tabular-nums ${remainingBalancePaise > 0 ? "text-[#B36B1E]" : "text-[#3E6B4C]"}`}>
              {money(remainingBalance)}
            </p>
          </div>
        </div>
        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          Create Booking
        </Button>
      </div>
    </form>
  )
}
