"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";

export interface SearchableSelectOption {
    value: string;
    label: string;
    searchValue?: string;
    disabled?: boolean;
}

interface SearchableSelectProps {
    id?: string;
    value: string;
    options: SearchableSelectOption[];
    placeholder: string;
    searchPlaceholder: string;
    onValueChange: (value: string) => void;
    disabled?: boolean;
}

export function SearchableSelect({
    id,
    value,
    options,
    placeholder,
    searchPlaceholder,
    onValueChange,
    disabled = false,
}: SearchableSelectProps) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const selectedOption = options.find((option) => option.value === value);
    const query = search.trim().toLocaleLowerCase();
    const filteredOptions = options.filter((option) =>
        `${option.label} ${option.searchValue ?? ""}`.toLocaleLowerCase().includes(query)
    );

    return (
        <Popover
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen);
                if (nextOpen) setSearch("");
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    className="h-10 w-full justify-between font-normal"
                    disabled={disabled}
                >
                    <span className="truncate text-left">
                        {selectedOption?.label ?? placeholder}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className="z-[60] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-2"
            >
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        autoFocus
                        aria-label={searchPlaceholder}
                        placeholder={searchPlaceholder}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") event.preventDefault();
                        }}
                        className="pl-9"
                    />
                </div>
                <div role="listbox" className="max-h-60 overflow-y-auto">
                    {filteredOptions.map((option) => {
                        const isSelected = option.value === value;
                        return (
                            <button
                                key={option.value || "__empty__"}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                disabled={option.disabled}
                                onClick={() => {
                                    onValueChange(option.value);
                                    setOpen(false);
                                }}
                                className="flex w-full items-center rounded-sm px-2 py-2 text-left text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                            >
                                <Check className={`mr-2 h-4 w-4 shrink-0 ${isSelected ? "opacity-100" : "opacity-0"}`} />
                                <span className="truncate">{option.label}</span>
                            </button>
                        );
                    })}
                    {filteredOptions.length === 0 && (
                        <p className="px-2 py-4 text-center text-sm text-muted-foreground">
                            No options found.
                        </p>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
