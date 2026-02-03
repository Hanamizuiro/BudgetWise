// UI Components Index
// Export all themed components for easy imports

// Core themed components
export {
    ThemedAvatar,
    ThemedBadge,
    ThemedCheckbox,
    ThemedDivider,
    ThemedProgress,
    ThemedRadio,
    ThemedRadioGroup,
    ThemedSkeleton,
    ThemedSwitch
} from "./ThemedComponents";

// Extracted core components
export { ThemedButton } from "./ThemedButton";
export { ThemedCard } from "./ThemedCard";
export { ThemedInput } from "./ThemedInput";
export { ThemedText } from "./ThemedText";

// Layout Components
export { ScreenLayout } from "./ScreenLayout";
export { ThemedSafeArea } from "./ThemedSafeArea";
export { ThemedView } from "./ThemedView";

// Icon Component
export { ThemedIcon } from "./ThemedIcon";

// Custom Alert
export { default as CustomAlert, useCustomAlert } from "./CustomAlert";
export type { AlertButton } from "./CustomAlert";

// Confirm Dialog
export { default as ConfirmDialog, useConfirmDialog } from "./ConfirmDialog";
export type { ConfirmDialogButton, ConfirmDialogConfig } from "./ConfirmDialog";

// Toast notifications (new modern toasts)
export { ToastProvider, useToast } from "./Toast";
export type { ToastConfig, ToastType } from "./Toast";

// Legacy themed toast (if still used)
export { ThemedToast } from "./ThemedToast";
export type { ToastVariant } from "./ThemedToast";

// Select/Dropdown
export { ThemedSelect } from "./ThemedSelect";
export type { SelectOption } from "./ThemedSelect";

// Tabs
export { ThemedTabContent, ThemedTabs } from "./ThemedTabs";
export type { TabItem } from "./ThemedTabs";

// Bottom Sheet
export { SheetAction, SheetSection, ThemedSheet } from "./ThemedSheet";
export type { ThemedSheetRef } from "./ThemedSheet";

