"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createContactAction } from "./actions";

export function AddContactForm() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  function submit() {
    const name = nameRef.current?.value.trim();
    const phone = phoneRef.current?.value.trim();
    if (!name || !phone) {
      toast.error("Name and phone are required");
      return;
    }
    start(async () => {
      const res = await createContactAction({ name, phone, email: emailRef.current?.value.trim() });
      if (!res.ok) {
        toast.error(res.error ?? "Could not add contact");
        return;
      }
      toast.success("Contact added");
      setOpen(false);
      if (nameRef.current) nameRef.current.value = "";
      if (phoneRef.current) phoneRef.current.value = "";
      if (emailRef.current) emailRef.current.value = "";
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button className="inline-flex items-center gap-2 rounded-full bg-[#3E4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F3A2D]" />
        }
      >
        <Plus className="h-3.5 w-3.5" />
        Add Contact
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Add contact</DialogTitle>
        <DialogDescription>Marketing consent is opted out by default — set it explicitly after adding.</DialogDescription>
        <div className="mt-4 grid gap-3">
          <Input ref={nameRef} placeholder="Name" />
          <Input ref={phoneRef} placeholder="Phone number" />
          <Input ref={emailRef} placeholder="Email (optional)" type="email" />
          <Button type="button" onClick={submit} disabled={pending}>
            {pending ? "Adding…" : "Add contact"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
