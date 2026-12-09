"use client";

import { AlertCircle } from "lucide-react";

import { Card } from "@/components/ui/card";

export function RequireError({ message }: { message: string }) {
  return (
    <Card className="border-danger/50 bg-danger-soft">
      <div className="flex items-start gap-3 p-5">
        <AlertCircle className="h-5 w-5 text-danger mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm text-danger font-medium">{message}</p>
        </div>
      </div>
    </Card>
  );
}