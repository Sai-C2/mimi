import { Button, IconButton, Screen, useOnce } from "../../ui/ui.tsx";

export function FinishEmpty({ title, text, finish, leave }: { title: string; text: string; finish(): Promise<unknown>; leave(): void }) {
  const once = useOnce();
  return (
    <Screen left={<IconButton icon="close" label="Back to Today" onClick={leave} />} footer={<Button onClick={() => once(finish)}>Continue</Button>}>
      <div class="page-title"><h1 class="h1">{title}</h1><p class="muted measure">{text}</p></div>
    </Screen>
  );
}
