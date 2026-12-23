declare module "@paystack/inline-js" {
  type Callbacks = {
    onSuccess?: (transaction: { id?: number; reference?: string; message?: string }) => void;
    onCancel?: () => void;
    onError?: (error: { message?: string }) => void;
  };
  export default class PaystackPop {
    resumeTransaction(accessCode: string, callbacks?: Callbacks): unknown;
  }
}
