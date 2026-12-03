import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, GraduationCap } from "lucide-react";

const GRADES = [5, 6, 7, 8, 9, 10, 11, 12] as const;
const GRADE_NAMES: Record<(typeof GRADES)[number], string> = {
  5: "الخامس",
  6: "السادس",
  7: "السابع",
  8: "الثامن",
  9: "التاسع",
  10: "العاشر",
  11: "الحادي عشر",
  12: "الثاني عشر",
};

type GradePickerProps = {
  grade: number;
  onChange: (grade: number) => void;
  variant?: "topbar" | "preferences";
  profileIndependent?: boolean;
};

export function GradePicker({ grade, onChange, variant = "topbar", profileIndependent = false }: GradePickerProps) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<"above" | "below">("above");
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelId = useId();
  const selectedIndex = Math.max(0, GRADES.indexOf(grade as (typeof GRADES)[number]));

  function showPicker() {
    const trigger = triggerRef.current?.getBoundingClientRect();
    if (trigger) {
      const estimatedPanelHeight = Math.min(340, window.innerHeight - 24);
      const spaceAbove = trigger.top - 12;
      const spaceBelow = window.innerHeight - trigger.bottom - 12;
      setPlacement(spaceAbove >= estimatedPanelHeight || spaceAbove > spaceBelow ? "above" : "below");
    }
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function focusOption(index: number) {
    const wrappedIndex = (index + GRADES.length) % GRADES.length;
    optionRefs.current[wrappedIndex]?.focus();
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    showPicker();
    window.requestAnimationFrame(() => focusOption(selectedIndex));
  }

  function handleOptionsKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const currentIndex = optionRefs.current.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusOption(currentIndex + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOption(GRADES.length - 1);
    }
  }

  function chooseGrade(nextGrade: number) {
    onChange(nextGrade);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div
      ref={pickerRef}
      className={`grade-picker grade-picker-${variant}${open ? " grade-picker-open" : ""}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="grade-picker-trigger"
        aria-label={`${profileIndependent ? "صف التصفح" : "الصف الدراسي"} الحالي: ${GRADE_NAMES[grade as keyof typeof GRADE_NAMES] ?? grade}، تغيير الصف`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => open ? setOpen(false) : showPicker()}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="grade-picker-cap" aria-hidden="true"><GraduationCap size={18} strokeWidth={1.8} /></span>
        <span className="grade-picker-copy">
          <span className="grade-picker-label">{profileIndependent ? "صف التصفح" : "الصف الدراسي"}</span>
          <strong className="grade-picker-value">
            <span className="grade-picker-value-full">الصف {GRADE_NAMES[grade as keyof typeof GRADE_NAMES] ?? grade}</span>
            <span className="grade-picker-value-compact">{grade.toLocaleString("ar")}</span>
          </strong>
        </span>
        <ChevronDown className="grade-picker-chevron" size={15} aria-hidden="true" />
      </button>

      {open && (
        <div className={`grade-picker-panel${placement === "below" ? " grade-picker-panel-below" : ""}`}>
          <div className="grade-picker-panel-heading">
            <strong>{profileIndependent ? "اختر صف التصفح" : "اختر صفك"}</strong>
            <span>{profileIndependent ? "هذا الاختيار لا يغيّر الصف المرتبط بملف حسابك" : "تتحدّث مساحة التعلّم مع اختيارك"}</span>
          </div>
          <div className="grade-picker-options" id={panelId} role="listbox" aria-label="الصفوف الدراسية" onKeyDown={handleOptionsKeyDown}>
            {GRADES.map((option, index) => {
              const selected = option === grade;
              return (
                <button
                  key={option}
                  ref={(node) => { optionRefs.current[index] = node; }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className={`grade-picker-option${selected ? " grade-picker-option-selected" : ""}`}
                  onClick={() => chooseGrade(option)}
                >
                  <span className="grade-picker-option-number">{option.toLocaleString("ar")}</span>
                  <span className="grade-picker-option-copy">
                    <strong>الصف {GRADE_NAMES[option]}</strong>
                    <small>{selected ? profileIndependent ? "صف التصفح الحالي" : "صفك الحالي" : "عرض مواد هذا الصف"}</small>
                  </span>
                  {selected && <Check className="grade-picker-option-check" size={17} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
