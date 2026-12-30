'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
    PlusSignCircleIcon,
    Invoice01Icon,
    TrendingUpIcon,
    Briefcase01Icon,
    FavouriteIcon,
    User02Icon,
    AlertCircleIcon,
    QrCode01Icon,
} from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import { useFinancialStore } from '@/store/transactionStore';
import { useToastStore } from '@/store/toastStore';
import dynamic from 'next/dynamic';
import {
    EXPENSE_CATEGORIES,
    CATEGORY_BG_MAP,
    CURRENCY_FORMAT_OPTIONS,
    NUMBER_LOCALE,
    getCurrencySymbol,
} from '@/lib/constants';
import {
    applyDivideByTwo,
    hasMathOperator,
    parseAmountExpression,
} from '@/lib/amountExpression';
import {
    buildExpenseSuggestions,
    buildIncomeSuggestions,
    filterExpenseSuggestions,
    filterIncomeSuggestions,
    type ExpenseSuggestion,
    type IncomeSuggestion,
} from '@/lib/descriptionAutocomplete';
import type { ExpenseCategory, ExpenseEntry, IncomeEntry } from '@/types';
import { ParsedReceiptQr } from '@/lib/qrParser';

const QrScannerModal = dynamic(
    () => import('@/components/scanner/QrScannerModal').then((m) => m.QrScannerModal),
    { ssr: false }
);

const EMPTY_EXPENSES: ExpenseEntry[] = [];
const EMPTY_INCOMES: IncomeEntry[] = [];

const MATH_OPERATORS: ReadonlyArray<{ symbol: string; value: string; label: string }> = [
    { symbol: '+', value: '+', label: 'Събиране (+)' },
    { symbol: '−', value: '-', label: 'Изваждане (−)' },
    { symbol: '×', value: '*', label: 'Умножение (×)' },
    { symbol: '÷', value: '/', label: 'Деление (÷)' },
];

const MAX_AMOUNT = 9_999_999_999.99;

function canInsertMathOperator(current: string): boolean {
    const trimmed = current.trimEnd();
    if (!trimmed || trimmed === '-' || trimmed === '−') return false;
    if (trimmed.endsWith('.') || trimmed.endsWith(',')) return false;
    return /\d|[+\-*/−×÷]$/.test(trimmed);
}

function appendMathOperator(current: string, operator: string): string {
    if (!canInsertMathOperator(current)) return current;
    const trimmed = current.trimEnd();
    if (/[+\-*/−×÷]$/.test(trimmed)) {
        return `${trimmed.slice(0, -1)}${operator}`;
    }
    return `${trimmed}${operator}`;
}

// ── Validation Schemas ────────────────────────────────────────────────────────

const amountStringSchema = z.string().superRefine((val, ctx) => {
    const parsed = parseAmountExpression(val);
    if (parsed === null || parsed > MAX_AMOUNT) {
        ctx.addIssue({
            code: 'custom',
            message: 'Моля, въведете валидно число',
        });
        return;
    }
    if (parsed <= 0) {
        ctx.addIssue({
            code: 'custom',
            message: 'Сумата трябва да е по-голяма от 0',
        });
    }
});

const expenseSchema = z.object({
    description: z
        .string()
        .min(1, 'Описанието е задължително')
        .max(80, 'Описанието е твърде дълго'),
    amount: amountStringSchema,
    category: z.enum(
        EXPENSE_CATEGORIES as [ExpenseCategory, ...ExpenseCategory[]]
    ),
    isWorkExpense: z.boolean(),
    isWithKami: z.boolean(),
    isWithOthers: z.boolean(),
});

const incomeSchema = z.object({
    amount: amountStringSchema,
    description: z.string().max(100, 'Описанието е твърде дълго'),
    isWorkIncome: z.boolean(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;
type IncomeFormValues = z.infer<typeof incomeSchema>;

type TabType = 'expense' | 'income';

export interface QuickTransactionFormProps {
    initialTab?: TabType;
    initialScanIntent?: boolean;
    onShortcutConsumed?: () => void;
}

interface InlineMathStripProps {
    rawAmount: string;
    currency: string;
    accentClass: string;
    className?: string;
    onBlur?: (e: React.FocusEvent<HTMLDivElement>) => void;
    onInsertOperator: (operator: string) => void;
    onDivideByTwo: () => void;
    onEvaluate: () => void;
}

const InlineMathStrip = ({
    rawAmount,
    currency,
    accentClass,
    className = '',
    onBlur,
    onInsertOperator,
    onDivideByTwo,
    onEvaluate,
}: InlineMathStripProps): React.ReactElement => {
    const hasOp = hasMathOperator(rawAmount);
    const previewValue = hasOp ? parseAmountExpression(rawAmount) : null;
    const canEvaluate = hasOp && previewValue !== null && previewValue > 0 && previewValue <= MAX_AMOUNT;
    const canOperate = canInsertMathOperator(rawAmount);
    const canDivide = (() => {
        const parsed = parseAmountExpression(rawAmount);
        return parsed !== null && parsed > 0 && parsed <= MAX_AMOUNT;
    })();

    const buttonBaseClass =
        'min-h-[44px] min-w-[44px] px-2.5 rounded-lg border border-stone-200/80 bg-white text-sm font-semibold text-stone-700 hover:bg-stone-50 hover:border-stone-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none disabled:opacity-40 disabled:cursor-not-allowed';

    return (
        <div
            role="toolbar"
            aria-label="Бързи изчисления"
            data-math-strip="true"
            onBlur={onBlur}
            className={`flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200/70 bg-stone-50/80 p-1.5 ${className}`}
        >
            {MATH_OPERATORS.map((op) => (
                <button
                    key={op.value}
                    type="button"
                    aria-label={op.label}
                    disabled={!canOperate}
                    onPointerDown={(e) => e.preventDefault()}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onInsertOperator(op.value)}
                    className={buttonBaseClass}
                >
                    {op.symbol}
                </button>
            ))}

            <button
                type="button"
                aria-label="Раздели на 2"
                disabled={!canDivide}
                onPointerDown={(e) => e.preventDefault()}
                onMouseDown={(e) => e.preventDefault()}
                onClick={onDivideByTwo}
                className={`${buttonBaseClass} text-xs tabular-nums`}
            >
                ÷2
            </button>

            {canEvaluate && (
                <>
                    <button
                        type="button"
                        aria-label="Изчисли сумата"
                        onPointerDown={(e) => e.preventDefault()}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={onEvaluate}
                        className={`min-h-[44px] min-w-[44px] px-2.5 rounded-lg border text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none ${accentClass}`}
                    >
                        =
                    </button>
                    <span className="ml-auto px-2 py-1 text-xs font-semibold text-stone-700 tabular-nums whitespace-nowrap">
                        = {previewValue.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}&nbsp;{currency}
                    </span>
                </>
            )}
        </div>
    );
};

/**
 * Unified, space-efficient Quick Transaction card.
 * Allows users to toggle seamlessly between logging an Expense or Income,
 * with inline toggle chips, decimal math input, and 0ms in-memory autocomplete.
 */
export const QuickTransactionForm = ({
    initialTab = 'income',
    initialScanIntent = false,
    onShortcutConsumed,
}: QuickTransactionFormProps = {}): React.ReactElement => {
    const [activeTab, setActiveTab] = useState<TabType>(initialTab);

    const addExpense = useFinancialStore((s) => s.addExpense);
    const addIncome = useFinancialStore((s) => s.addIncome);
    const expenseEntries = useFinancialStore((s) => s.expenseEntries ?? EMPTY_EXPENSES);
    const incomeEntries = useFinancialStore((s) => s.incomeEntries ?? EMPTY_INCOMES);
    const selectedDate = useFinancialStore((s) => s.selectedDate);
    const setSelectedDate = useFinancialStore((s) => s.setSelectedDate);
    const storeError = useFinancialStore((s) => s.error);
    const showToast = useToastStore((s) => s.showToast);

    const [isSubmittingForm, setIsSubmittingForm] = useState(false);
    const [isQrScannerOpen, setIsQrScannerOpen] = useState<boolean>(initialScanIntent);
    const [scanRequireUserGesture, setScanRequireUserGesture] = useState<boolean>(initialScanIntent);
    const [expenseAmountFocused, setExpenseAmountFocused] = useState(false);
    const [incomeAmountFocused, setIncomeAmountFocused] = useState(false);
    const [expenseDescOpen, setExpenseDescOpen] = useState(false);
    const [incomeDescOpen, setIncomeDescOpen] = useState(false);
    const [expenseHighlightedIndex, setExpenseHighlightedIndex] = useState(-1);
    const [incomeHighlightedIndex, setIncomeHighlightedIndex] = useState(-1);
    const shortcutConsumedRef = useRef(false);
    const expenseAmountInputRef = useRef<HTMLInputElement | null>(null);
    const incomeAmountInputRef = useRef<HTMLInputElement | null>(null);
    const expenseMathStripRef = useRef<HTMLDivElement | null>(null);
    const incomeMathStripRef = useRef<HTMLDivElement | null>(null);
    const expenseComboboxRef = useRef<HTMLDivElement | null>(null);
    const incomeComboboxRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (shortcutConsumedRef.current || !onShortcutConsumed) return;
        if (initialTab === 'expense' || initialScanIntent) {
            shortcutConsumedRef.current = true;
            onShortcutConsumed();
        }
    }, [initialTab, initialScanIntent, onShortcutConsumed]);

    // ── 0ms In-Memory Autocomplete Indexes ────────────────────────────────────
    const expenseSuggestionIndex = useMemo(
        () => buildExpenseSuggestions(expenseEntries),
        [expenseEntries]
    );
    const incomeSuggestionIndex = useMemo(
        () => buildIncomeSuggestions(incomeEntries),
        [incomeEntries]
    );

    // ── Expense Form Setup ────────────────────────────────────────────────────
    const {
        register: registerExpense,
        handleSubmit: handleSubmitExpense,
        reset: resetExpense,
        setValue: setExpenseValue,
        control: expenseControl,
        formState: { errors: expenseErrors, isSubmitting: isExpenseSubmitting },
    } = useForm<ExpenseFormValues>({
        resolver: zodResolver(expenseSchema),
        defaultValues: {
            amount: '',
            category: EXPENSE_CATEGORIES[0],
            description: '',
            isWorkExpense: false,
            isWithKami: false,
            isWithOthers: false,
        },
    });

    const expenseAmountRaw = useWatch({ control: expenseControl, name: 'amount' }) ?? '';
    const expenseDescriptionRaw = useWatch({ control: expenseControl, name: 'description' }) ?? '';
    const isWorkExpense = useWatch({ control: expenseControl, name: 'isWorkExpense' }) ?? false;
    const isWithKami = useWatch({ control: expenseControl, name: 'isWithKami' }) ?? false;
    const isWithOthers = useWatch({ control: expenseControl, name: 'isWithOthers' }) ?? false;

    const matchingExpenseSuggestions = useMemo(
        () => filterExpenseSuggestions(expenseSuggestionIndex, expenseDescriptionRaw),
        [expenseSuggestionIndex, expenseDescriptionRaw]
    );
    const showExpenseMathStrip = expenseAmountFocused || hasMathOperator(expenseAmountRaw);
    const showExpenseListbox = expenseDescOpen && matchingExpenseSuggestions.length > 0;

    // ── Income Form Setup ─────────────────────────────────────────────────────
    const {
        register: registerIncome,
        handleSubmit: handleSubmitIncome,
        reset: resetIncome,
        setValue: setIncomeValue,
        control: incomeControl,
        formState: { errors: incomeErrors, isSubmitting: isIncomeSubmitting },
    } = useForm<IncomeFormValues>({
        resolver: zodResolver(incomeSchema),
        defaultValues: {
            amount: '',
            description: '',
            isWorkIncome: false,
        },
    });

    const incomeAmountRaw = useWatch({ control: incomeControl, name: 'amount' }) ?? '';
    const incomeDescriptionRaw = useWatch({ control: incomeControl, name: 'description' }) ?? '';
    const isWorkIncome = useWatch({ control: incomeControl, name: 'isWorkIncome' }) ?? false;

    const matchingIncomeSuggestions = useMemo(
        () => filterIncomeSuggestions(incomeSuggestionIndex, incomeDescriptionRaw),
        [incomeSuggestionIndex, incomeDescriptionRaw]
    );
    const showIncomeMathStrip = incomeAmountFocused || hasMathOperator(incomeAmountRaw);
    const showIncomeListbox = incomeDescOpen && matchingIncomeSuggestions.length > 0;

    const handleCloseQrScanner = () => {
        setIsQrScannerOpen(false);
        setScanRequireUserGesture(false);
    };

    const handleScanSuccess = (parsed: ParsedReceiptQr) => {
        setIsQrScannerOpen(false);
        setScanRequireUserGesture(false);
        setActiveTab('expense');
        setExpenseValue('amount', parsed.amount.toFixed(2), { shouldValidate: true, shouldDirty: true });
        setSelectedDate(parsed.date);

        const currencyWord = parsed.date < '2026-01-01' ? 'лв.' : 'евро';
        showToast(`Заредена сума: ${parsed.amount.toFixed(2)} ${currencyWord}`);
    };

    const handleTabSwitch = (nextTab: TabType) => {
        setActiveTab(nextTab);
        setExpenseAmountFocused(false);
        setIncomeAmountFocused(false);
        setExpenseDescOpen(false);
        setIncomeDescOpen(false);
        setExpenseHighlightedIndex(-1);
        setIncomeHighlightedIndex(-1);
    };

    const applyExpenseSuggestion = (suggestion: ExpenseSuggestion) => {
        setExpenseValue('description', suggestion.description, { shouldValidate: true, shouldDirty: true });
        setExpenseValue('category', suggestion.category, { shouldValidate: true, shouldDirty: true });
        setExpenseValue('isWorkExpense', suggestion.isWorkExpense, { shouldDirty: true });
        setExpenseValue('isWithKami', suggestion.isWithKami, { shouldDirty: true });
        setExpenseValue('isWithOthers', suggestion.isWithOthers, { shouldDirty: true });
        setExpenseDescOpen(false);
        setExpenseHighlightedIndex(-1);
    };

    const applyIncomeSuggestion = (suggestion: IncomeSuggestion) => {
        setIncomeValue('description', suggestion.description, { shouldValidate: true, shouldDirty: true });
        setIncomeValue('isWorkIncome', suggestion.isWorkIncome, { shouldDirty: true });
        setIncomeDescOpen(false);
        setIncomeHighlightedIndex(-1);
    };

    const onExpenseSubmit = async (data: ExpenseFormValues): Promise<void> => {
        if (isSubmittingForm) return;
        const numericAmount = parseAmountExpression(data.amount);
        if (numericAmount === null || numericAmount <= 0) return;
        setIsSubmittingForm(true);

        try {
            await addExpense({
                date: selectedDate,
                amount: numericAmount,
                description: data.description,
                category: data.category,
                isWorkExpense: data.isWorkExpense,
                isWithKami: data.isWithKami,
                isWithOthers: data.isWithOthers,
            });

            const currentError = useFinancialStore.getState().error;
            if (currentError) {
                showToast(currentError, 'error');
                return;
            }

            showToast('Разходът е добавен успешно');
            resetExpense({
                amount: '',
                category: EXPENSE_CATEGORIES[0],
                description: '',
                isWorkExpense: false,
                isWithKami: false,
                isWithOthers: false,
            });
            setExpenseAmountFocused(false);
            setExpenseDescOpen(false);
            setExpenseHighlightedIndex(-1);
        } finally {
            setIsSubmittingForm(false);
        }
    };

    const onIncomeSubmit = async (data: IncomeFormValues): Promise<void> => {
        if (isSubmittingForm) return;
        const numericAmount = parseAmountExpression(data.amount);
        if (numericAmount === null || numericAmount <= 0) return;
        setIsSubmittingForm(true);

        try {
            await addIncome({
                date: selectedDate,
                amount: numericAmount,
                description: data.description || '',
                isWorkIncome: data.isWorkIncome,
                isWithKami: false,
            });

            const currentError = useFinancialStore.getState().error;
            if (currentError) {
                showToast(currentError, 'error');
                return;
            }

            showToast('Приходът е добавен успешно');
            resetIncome({
                amount: '',
                description: '',
                isWorkIncome: false,
            });
            setIncomeAmountFocused(false);
            setIncomeDescOpen(false);
            setIncomeHighlightedIndex(-1);
        } finally {
            setIsSubmittingForm(false);
        }
    };

    // ── Field Registrations (composed cleanly with focus/blur/change) ─────────
    const expenseAmountReg = registerExpense('amount');
    const incomeAmountReg = registerIncome('amount');
    const expenseDescReg = registerExpense('description');
    const incomeDescReg = registerIncome('description');

    const isFocusWithinMathGroup = (
        nextTarget: EventTarget | null,
        inputEl: HTMLInputElement | null,
        groupEl: HTMLDivElement | null
    ): boolean => {
        if (!nextTarget || !(nextTarget instanceof Node)) return false;
        if (inputEl && inputEl === nextTarget) return true;
        if (groupEl && groupEl.contains(nextTarget)) return true;
        return Boolean(
            nextTarget instanceof Element && nextTarget.closest('[data-math-strip="true"]')
        );
    };

    const handleExpenseAmountBlur = (e: React.FocusEvent<HTMLInputElement>) => {
        expenseAmountReg.onBlur(e);
        if (isFocusWithinMathGroup(e.relatedTarget, expenseAmountInputRef.current, expenseMathStripRef.current)) {
            return;
        }
        if (hasMathOperator(e.target.value)) {
            const evaluated = parseAmountExpression(e.target.value);
            if (evaluated !== null && evaluated > 0 && evaluated <= MAX_AMOUNT) {
                setExpenseValue('amount', evaluated.toFixed(2), { shouldValidate: true, shouldDirty: true });
            }
        }
        setExpenseAmountFocused(false);
    };

    const handleExpenseToolbarBlur = (e: React.FocusEvent<HTMLDivElement>) => {
        if (isFocusWithinMathGroup(e.relatedTarget, expenseAmountInputRef.current, expenseMathStripRef.current)) {
            return;
        }
        if (hasMathOperator(expenseAmountRaw)) {
            const evaluated = parseAmountExpression(expenseAmountRaw);
            if (evaluated !== null && evaluated > 0 && evaluated <= MAX_AMOUNT) {
                setExpenseValue('amount', evaluated.toFixed(2), { shouldValidate: true, shouldDirty: true });
            }
        }
        setExpenseAmountFocused(false);
    };

    const handleIncomeAmountBlur = (e: React.FocusEvent<HTMLInputElement>) => {
        incomeAmountReg.onBlur(e);
        if (isFocusWithinMathGroup(e.relatedTarget, incomeAmountInputRef.current, incomeMathStripRef.current)) {
            return;
        }
        if (hasMathOperator(e.target.value)) {
            const evaluated = parseAmountExpression(e.target.value);
            if (evaluated !== null && evaluated > 0 && evaluated <= MAX_AMOUNT) {
                setIncomeValue('amount', evaluated.toFixed(2), { shouldValidate: true, shouldDirty: true });
            }
        }
        setIncomeAmountFocused(false);
    };

    const handleIncomeToolbarBlur = (e: React.FocusEvent<HTMLDivElement>) => {
        if (isFocusWithinMathGroup(e.relatedTarget, incomeAmountInputRef.current, incomeMathStripRef.current)) {
            return;
        }
        if (hasMathOperator(incomeAmountRaw)) {
            const evaluated = parseAmountExpression(incomeAmountRaw);
            if (evaluated !== null && evaluated > 0 && evaluated <= MAX_AMOUNT) {
                setIncomeValue('amount', evaluated.toFixed(2), { shouldValidate: true, shouldDirty: true });
            }
        }
        setIncomeAmountFocused(false);
    };

    const handleExpenseDescKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            if (matchingExpenseSuggestions.length === 0) return;
            e.preventDefault();
            if (!expenseDescOpen) {
                setExpenseDescOpen(true);
                setExpenseHighlightedIndex(0);
            } else {
                setExpenseHighlightedIndex((prev) =>
                    prev + 1 >= matchingExpenseSuggestions.length ? 0 : prev + 1
                );
            }
        } else if (e.key === 'ArrowUp') {
            if (matchingExpenseSuggestions.length === 0) return;
            e.preventDefault();
            if (!expenseDescOpen) {
                setExpenseDescOpen(true);
                setExpenseHighlightedIndex(matchingExpenseSuggestions.length - 1);
            } else {
                setExpenseHighlightedIndex((prev) =>
                    prev <= 0 ? matchingExpenseSuggestions.length - 1 : prev - 1
                );
            }
        } else if (e.key === 'Enter') {
            if (
                showExpenseListbox &&
                expenseHighlightedIndex >= 0 &&
                expenseHighlightedIndex < matchingExpenseSuggestions.length
            ) {
                e.preventDefault();
                applyExpenseSuggestion(matchingExpenseSuggestions[expenseHighlightedIndex]);
            }
        } else if (e.key === 'Escape' && showExpenseListbox) {
            e.preventDefault();
            e.stopPropagation();
            setExpenseDescOpen(false);
            setExpenseHighlightedIndex(-1);
        }
    };

    const handleIncomeDescKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            if (matchingIncomeSuggestions.length === 0) return;
            e.preventDefault();
            if (!incomeDescOpen) {
                setIncomeDescOpen(true);
                setIncomeHighlightedIndex(0);
            } else {
                setIncomeHighlightedIndex((prev) =>
                    prev + 1 >= matchingIncomeSuggestions.length ? 0 : prev + 1
                );
            }
        } else if (e.key === 'ArrowUp') {
            if (matchingIncomeSuggestions.length === 0) return;
            e.preventDefault();
            if (!incomeDescOpen) {
                setIncomeDescOpen(true);
                setIncomeHighlightedIndex(matchingIncomeSuggestions.length - 1);
            } else {
                setIncomeHighlightedIndex((prev) =>
                    prev <= 0 ? matchingIncomeSuggestions.length - 1 : prev - 1
                );
            }
        } else if (e.key === 'Enter') {
            if (
                showIncomeListbox &&
                incomeHighlightedIndex >= 0 &&
                incomeHighlightedIndex < matchingIncomeSuggestions.length
            ) {
                e.preventDefault();
                applyIncomeSuggestion(matchingIncomeSuggestions[incomeHighlightedIndex]);
            }
        } else if (e.key === 'Escape' && showIncomeListbox) {
            e.preventDefault();
            e.stopPropagation();
            setIncomeDescOpen(false);
            setIncomeHighlightedIndex(-1);
        }
    };

    const currency = getCurrencySymbol(selectedDate);

    const inputBaseClass =
        'w-full px-3 py-2 border border-stone-200 rounded-lg text-sm text-stone-800 placeholder-stone-400 bg-stone-50/50 hover:bg-white focus:bg-white focus:outline-none transition-colors';

    const expenseListboxId = 'quick-expense-desc-listbox';
    const incomeListboxId = 'quick-income-desc-listbox';

    return (
        <div className="flex flex-col">
            {/* Tab Switcher: Income first, Expense second */}
            <div className="flex p-1 bg-stone-100 rounded-xl mb-4">
                <button
                    type="button"
                    onClick={() => handleTabSwitch('income')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-transform duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                        activeTab === 'income'
                            ? 'bg-white text-emerald-600 shadow-xs ring-1 ring-black/5'
                            : 'text-stone-500 hover:text-stone-800'
                    }`}
                >
                    <AppIcon icon={TrendingUpIcon} size={15} />
                    <span>Приход</span>
                </button>
                <button
                    type="button"
                    onClick={() => handleTabSwitch('expense')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-transform duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                        activeTab === 'expense'
                            ? 'bg-white text-rose-600 shadow-xs ring-1 ring-black/5'
                            : 'text-stone-500 hover:text-stone-800'
                    }`}
                >
                    <AppIcon icon={Invoice01Icon} size={15} />
                    <span>Разход</span>
                </button>
            </div>

            {/* ── EXPENSE FORM ────────────────────────────────────────────── */}
            {activeTab === 'expense' && (
                <form
                    onSubmit={handleSubmitExpense(onExpenseSubmit)}
                    className="flex flex-col gap-3"
                    noValidate
                >
                    {/* Amount & Category side-by-side on sm:+ */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="flex flex-col gap-1 sm:order-1">
                            <label
                                htmlFor="quick-expense-amount"
                                className="text-xs font-medium text-stone-600"
                            >
                                Сума
                            </label>
                            <div className="relative flex items-center">
                                <span className="absolute left-3 text-stone-400 text-xs font-medium select-none pointer-events-none">
                                    {currency}
                                </span>
                                <input
                                    id="quick-expense-amount"
                                    type="text"
                                    inputMode="decimal"
                                    autoComplete="off"
                                    placeholder="0.00"
                                    {...expenseAmountReg}
                                    ref={(el) => {
                                        expenseAmountReg.ref(el);
                                        expenseAmountInputRef.current = el;
                                    }}
                                    onFocus={() => setExpenseAmountFocused(true)}
                                    onBlur={handleExpenseAmountBlur}
                                    className={`${inputBaseClass} ${currency.length > 1 ? 'pl-9' : 'pl-7'} pr-9 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 font-semibold tabular-nums`}
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        setScanRequireUserGesture(false);
                                        setIsQrScannerOpen(true);
                                    }}
                                    className="absolute right-1.5 p-1 rounded-md text-stone-400 hover:text-emerald-600 hover:bg-emerald-50 transition-transform duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                                    title="Сканирай касов бон"
                                    aria-label="Сканирай касов бон с QR код"
                                >
                                    <AppIcon icon={QrCode01Icon} size={16} />
                                </button>
                            </div>
                            {expenseErrors.amount && (
                                <p className="text-[11px] text-rose-500 font-medium">
                                    {expenseErrors.amount.message}
                                </p>
                            )}
                        </div>

                        {showExpenseMathStrip && (
                            <div ref={expenseMathStripRef} className="sm:col-span-2 sm:order-3">
                                <InlineMathStrip
                                    rawAmount={expenseAmountRaw}
                                    currency={currency}
                                    accentClass="bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100"
                                    onBlur={handleExpenseToolbarBlur}
                                    onInsertOperator={(op) =>
                                        setExpenseValue('amount', appendMathOperator(expenseAmountRaw, op), {
                                            shouldDirty: true,
                                        })
                                    }
                                    onDivideByTwo={() => {
                                        const halved = applyDivideByTwo(expenseAmountRaw);
                                        if (halved !== null) {
                                            setExpenseValue('amount', halved, {
                                                shouldValidate: true,
                                                shouldDirty: true,
                                            });
                                        }
                                    }}
                                    onEvaluate={() => {
                                        const evaluated = parseAmountExpression(expenseAmountRaw);
                                        if (evaluated !== null && evaluated > 0 && evaluated <= MAX_AMOUNT) {
                                            setExpenseValue('amount', evaluated.toFixed(2), {
                                                shouldValidate: true,
                                                shouldDirty: true,
                                            });
                                        }
                                    }}
                                />
                            </div>
                        )}

                        <div className="flex flex-col gap-1 sm:order-2">
                            <label
                                htmlFor="quick-expense-category"
                                className="text-xs font-medium text-stone-600"
                            >
                                Категория
                            </label>
                            <select
                                id="quick-expense-category"
                                {...registerExpense('category')}
                                className={`${inputBaseClass} focus:border-rose-400 focus:ring-2 focus:ring-rose-100 cursor-pointer`}
                            >
                                {EXPENSE_CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {CATEGORY_BG_MAP[cat]}
                                    </option>
                                ))}
                            </select>
                            {expenseErrors.category && (
                                <p className="text-[11px] text-rose-500 font-medium">
                                    {expenseErrors.category.message}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Description + 0ms Autocomplete Combobox */}
                    <div ref={expenseComboboxRef} className="flex flex-col gap-1 relative">
                        <label
                            htmlFor="quick-expense-desc"
                            className="text-xs font-medium text-stone-600"
                        >
                            Описание
                        </label>
                        <input
                            id="quick-expense-desc"
                            type="text"
                            role="combobox"
                            aria-autocomplete="list"
                            aria-expanded={showExpenseListbox}
                            aria-controls={showExpenseListbox ? expenseListboxId : undefined}
                            aria-activedescendant={
                                showExpenseListbox &&
                                expenseHighlightedIndex >= 0 &&
                                expenseHighlightedIndex < matchingExpenseSuggestions.length
                                    ? `${expenseListboxId}-${expenseHighlightedIndex}`
                                    : undefined
                            }
                            autoComplete="off"
                            placeholder="напр. пазаруване в супермаркет…"
                            {...expenseDescReg}
                            onFocus={() => {
                                setExpenseDescOpen(true);
                                setExpenseHighlightedIndex(-1);
                            }}
                            onBlur={(e) => {
                                expenseDescReg.onBlur(e);
                                if (
                                    e.relatedTarget instanceof Node &&
                                    expenseComboboxRef.current?.contains(e.relatedTarget)
                                ) {
                                    return;
                                }
                                setExpenseDescOpen(false);
                                setExpenseHighlightedIndex(-1);
                            }}
                            onChange={(e) => {
                                expenseDescReg.onChange(e);
                                setExpenseDescOpen(true);
                                setExpenseHighlightedIndex(-1);
                            }}
                            onKeyDown={handleExpenseDescKeyDown}
                            className={`${inputBaseClass} focus:border-rose-400 focus:ring-2 focus:ring-rose-100`}
                        />

                        {showExpenseListbox && (
                            <ul
                                id={expenseListboxId}
                                role="listbox"
                                aria-label="Предложения за описание"
                                onPointerDown={(e) => e.preventDefault()}
                                onMouseDown={(e) => e.preventDefault()}
                                className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-stone-200/80 bg-white shadow-lg overflow-hidden max-h-60 overflow-y-auto divide-y divide-stone-100"
                            >
                                {matchingExpenseSuggestions.map((suggestion, idx) => {
                                    const isActive = idx === expenseHighlightedIndex;
                                    return (
                                        <li
                                            key={suggestion.key}
                                            id={`${expenseListboxId}-${idx}`}
                                            role="option"
                                            aria-selected={isActive}
                                            onPointerDown={(e) => e.preventDefault()}
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => applyExpenseSuggestion(suggestion)}
                                            className={`flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 cursor-pointer transition-colors ${
                                                isActive ? 'bg-rose-50/80' : 'hover:bg-stone-50'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-medium text-stone-900 truncate">
                                                    {suggestion.description}
                                                </p>
                                                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                                    <span className="text-[11px] text-stone-500 truncate">
                                                        {CATEGORY_BG_MAP[suggestion.category]}
                                                    </span>
                                                    {suggestion.isWorkExpense && (
                                                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-800 border border-amber-400/30">
                                                            Работни
                                                        </span>
                                                    )}
                                                    {suggestion.isWithKami && (
                                                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-pink-500/10 text-pink-800 border border-pink-400/30">
                                                            Kami
                                                        </span>
                                                    )}
                                                    {suggestion.isWithOthers && (
                                                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-800 border border-emerald-400/30">
                                                            С Други
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-[11px] font-semibold text-stone-400 tabular-nums flex-shrink-0">
                                                ×{suggestion.count}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}

                        {expenseErrors.description && (
                            <p className="text-[11px] text-rose-500 font-medium">
                                {expenseErrors.description.message}
                            </p>
                        )}
                    </div>

                    {/* Modern Inline Chips for Flags */}
                    <div className="flex flex-col gap-1.5 pt-0.5">
                        <span className="text-[11px] font-medium text-stone-400 uppercase tracking-wider">
                            Маркери (по избор)
                        </span>
                        <div className="flex flex-wrap gap-2">
                            {/* Work tag chip */}
                            <button
                                type="button"
                                onClick={() => setExpenseValue('isWorkExpense', !isWorkExpense)}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                    isWorkExpense
                                        ? 'bg-amber-500/10 border-amber-400/40 text-amber-800 shadow-xs'
                                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-100/60'
                                }`}
                                aria-pressed={isWorkExpense}
                            >
                                <AppIcon icon={Briefcase01Icon} size={13} className={isWorkExpense ? 'text-amber-600' : 'text-stone-400'} />
                                <span>Работни</span>
                            </button>

                            {/* Kami tag chip */}
                            <button
                                type="button"
                                onClick={() => setExpenseValue('isWithKami', !isWithKami)}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                    isWithKami
                                        ? 'bg-pink-500/10 border-pink-400/40 text-pink-800 shadow-xs'
                                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-100/60'
                                }`}
                                aria-pressed={isWithKami}
                            >
                                <AppIcon icon={FavouriteIcon} size={13} className={isWithKami ? 'text-pink-600' : 'text-stone-400'} />
                                <span>Kami</span>
                            </button>

                            {/* Others tag chip */}
                            <button
                                type="button"
                                onClick={() => setExpenseValue('isWithOthers', !isWithOthers)}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                    isWithOthers
                                        ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-800 shadow-xs'
                                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-100/60'
                                }`}
                                aria-pressed={isWithOthers}
                            >
                                <AppIcon icon={User02Icon} size={13} className={isWithOthers ? 'text-emerald-600' : 'text-stone-400'} />
                                <span>С Други</span>
                            </button>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={isExpenseSubmitting || isSubmittingForm}
                        className="mt-1 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-rose-500 text-white text-xs font-semibold hover:bg-rose-600 transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <AppIcon icon={PlusSignCircleIcon} size={16} />
                        <span>{isSubmittingForm ? 'Запазване…' : 'Добави разход'}</span>
                    </button>
                </form>
            )}

            {/* ── INCOME FORM ─────────────────────────────────────────────── */}
            {activeTab === 'income' && (
                <form
                    onSubmit={handleSubmitIncome(onIncomeSubmit)}
                    className="flex flex-col gap-3"
                    noValidate
                >
                    {/* Amount */}
                    <div className="flex flex-col gap-1">
                        <label
                            htmlFor="quick-income-amount"
                            className="text-xs font-medium text-stone-600"
                        >
                            Спечелена сума
                        </label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-xs font-medium select-none pointer-events-none">
                                {currency}
                            </span>
                            <input
                                id="quick-income-amount"
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                placeholder="0.00"
                                {...incomeAmountReg}
                                ref={(el) => {
                                    incomeAmountReg.ref(el);
                                    incomeAmountInputRef.current = el;
                                }}
                                onFocus={() => setIncomeAmountFocused(true)}
                                onBlur={handleIncomeAmountBlur}
                                className={`${inputBaseClass} ${currency.length > 1 ? 'pl-9' : 'pl-7'} focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 font-semibold tabular-nums`}
                            />
                        </div>
                        {incomeErrors.amount && (
                            <p className="text-[11px] text-rose-500 font-medium">
                                {incomeErrors.amount.message}
                            </p>
                        )}
                        {showIncomeMathStrip && (
                            <div ref={incomeMathStripRef}>
                                <InlineMathStrip
                                    rawAmount={incomeAmountRaw}
                                    currency={currency}
                                    accentClass="bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                    className="mt-1"
                                    onBlur={handleIncomeToolbarBlur}
                                    onInsertOperator={(op) =>
                                        setIncomeValue('amount', appendMathOperator(incomeAmountRaw, op), {
                                            shouldDirty: true,
                                        })
                                    }
                                    onDivideByTwo={() => {
                                        const halved = applyDivideByTwo(incomeAmountRaw);
                                        if (halved !== null) {
                                            setIncomeValue('amount', halved, {
                                                shouldValidate: true,
                                                shouldDirty: true,
                                            });
                                        }
                                    }}
                                    onEvaluate={() => {
                                        const evaluated = parseAmountExpression(incomeAmountRaw);
                                        if (evaluated !== null && evaluated > 0 && evaluated <= MAX_AMOUNT) {
                                            setIncomeValue('amount', evaluated.toFixed(2), {
                                                shouldValidate: true,
                                                shouldDirty: true,
                                            });
                                        }
                                    }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Description + 0ms Autocomplete Combobox */}
                    <div ref={incomeComboboxRef} className="flex flex-col gap-1 relative">
                        <label
                            htmlFor="quick-income-desc"
                            className="text-xs font-medium text-stone-600"
                        >
                            Описание <span className="text-stone-400 font-normal">(по избор)</span>
                        </label>
                        <input
                            id="quick-income-desc"
                            type="text"
                            role="combobox"
                            aria-autocomplete="list"
                            aria-expanded={showIncomeListbox}
                            aria-controls={showIncomeListbox ? incomeListboxId : undefined}
                            aria-activedescendant={
                                showIncomeListbox &&
                                incomeHighlightedIndex >= 0 &&
                                incomeHighlightedIndex < matchingIncomeSuggestions.length
                                    ? `${incomeListboxId}-${incomeHighlightedIndex}`
                                    : undefined
                            }
                            autoComplete="off"
                            placeholder="напр. заплата, фрийланс, продажба…"
                            {...incomeDescReg}
                            onFocus={() => {
                                setIncomeDescOpen(true);
                                setIncomeHighlightedIndex(-1);
                            }}
                            onBlur={(e) => {
                                incomeDescReg.onBlur(e);
                                if (
                                    e.relatedTarget instanceof Node &&
                                    incomeComboboxRef.current?.contains(e.relatedTarget)
                                ) {
                                    return;
                                }
                                setIncomeDescOpen(false);
                                setIncomeHighlightedIndex(-1);
                            }}
                            onChange={(e) => {
                                incomeDescReg.onChange(e);
                                setIncomeDescOpen(true);
                                setIncomeHighlightedIndex(-1);
                            }}
                            onKeyDown={handleIncomeDescKeyDown}
                            className={`${inputBaseClass} focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100`}
                        />

                        {showIncomeListbox && (
                            <ul
                                id={incomeListboxId}
                                role="listbox"
                                aria-label="Предложения за описание"
                                onPointerDown={(e) => e.preventDefault()}
                                onMouseDown={(e) => e.preventDefault()}
                                className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-stone-200/80 bg-white shadow-lg overflow-hidden max-h-60 overflow-y-auto divide-y divide-stone-100"
                            >
                                {matchingIncomeSuggestions.map((suggestion, idx) => {
                                    const isActive = idx === incomeHighlightedIndex;
                                    return (
                                        <li
                                            key={suggestion.key}
                                            id={`${incomeListboxId}-${idx}`}
                                            role="option"
                                            aria-selected={isActive}
                                            onPointerDown={(e) => e.preventDefault()}
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => applyIncomeSuggestion(suggestion)}
                                            className={`flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 cursor-pointer transition-colors ${
                                                isActive ? 'bg-emerald-50/80' : 'hover:bg-stone-50'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                                                <p className="text-sm font-medium text-stone-900 truncate">
                                                    {suggestion.description}
                                                </p>
                                                {suggestion.isWorkIncome && (
                                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-blue-500/10 text-blue-800 border border-blue-400/30">
                                                        Работен приход
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[11px] font-semibold text-stone-400 tabular-nums flex-shrink-0">
                                                ×{suggestion.count}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}

                        {incomeErrors.description && (
                            <p className="text-[11px] text-rose-500 font-medium">
                                {incomeErrors.description.message}
                            </p>
                        )}
                    </div>

                    {/* Tag Chip for Work Income */}
                    <div className="flex flex-col gap-1.5 pt-0.5">
                        <span className="text-[11px] font-medium text-stone-400 uppercase tracking-wider">
                            Маркери
                        </span>
                        <div>
                            <button
                                type="button"
                                onClick={() => setIncomeValue('isWorkIncome', !isWorkIncome)}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                    isWorkIncome
                                        ? 'bg-blue-500/10 border-blue-400/40 text-blue-800 shadow-xs'
                                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-100/60'
                                }`}
                                aria-pressed={isWorkIncome}
                            >
                                <AppIcon icon={Briefcase01Icon} size={13} className={isWorkIncome ? 'text-blue-600' : 'text-stone-400'} />
                                <span>Работен приход</span>
                            </button>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={isIncomeSubmitting || isSubmittingForm}
                        className="mt-1 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <AppIcon icon={PlusSignCircleIcon} size={16} />
                        <span>{isSubmittingForm ? 'Запазване…' : 'Добави приход'}</span>
                    </button>
                </form>
            )}

            {storeError && (
                <div className="mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center gap-2 text-rose-700 text-xs">
                    <AppIcon icon={AlertCircleIcon} size={14} className="flex-shrink-0 text-rose-500" />
                    <span>
                        Грешка: {storeError.includes('check constraint') ? 'Невалидна категория в базата данни' : storeError}
                    </span>
                </div>
            )}

            {/* Receipt QR Scanner Modal */}
            {isQrScannerOpen && (
                <QrScannerModal
                    isOpen={isQrScannerOpen}
                    onClose={handleCloseQrScanner}
                    onScanSuccess={handleScanSuccess}
                    requireUserGesture={scanRequireUserGesture}
                />
            )}
        </div>
    );
};
