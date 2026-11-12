import Swal from 'sweetalert2';

const themed = Swal.mixin({
  customClass: {
    popup: 'brand-swal',
    confirmButton: 'btn btn-primary',
    denyButton: 'btn btn-danger',
    cancelButton: 'btn btn-dark',
  },
  buttonsStyling: false,
  reverseButtons: true,
});

/** Ask the user to confirm an action. Resolves true only if they confirm. */
export async function confirmAction({
  title,
  text,
  confirmText = 'Confirm',
  danger = false,
}: {
  title: string;
  text?: string;
  confirmText?: string;
  danger?: boolean;
}) {
  const res = await themed.fire({
    title,
    text,
    icon: danger ? 'warning' : 'question',
    iconColor: danger ? '#f87171' : '#eba51e',
    showCancelButton: true,
    confirmButtonText: confirmText,
    customClass: { popup: 'brand-swal', confirmButton: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, cancelButton: 'btn btn-dark' },
  });
  return res.isConfirmed;
}

/** Ask for a short text (e.g. a rejection reason). Resolves null if cancelled. */
export async function promptText({
  title,
  text,
  placeholder,
  confirmText = 'Submit',
  minLength = 3,
  inputType = 'text',
}: {
  title: string;
  text?: string;
  placeholder?: string;
  confirmText?: string;
  minLength?: number;
  inputType?: 'text' | 'password';
}) {
  const res = await themed.fire({
    title,
    text,
    input: inputType,
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: confirmText,
    inputValidator: (v) => (!v || v.trim().length < minLength ? `Please enter at least ${minLength} characters` : null),
  });
  return res.isConfirmed ? String(res.value).trim() : null;
}
