-- Borradores de la IA en la bandeja (30-dic-2026).
--
-- El agente ahora atiende el correo del buzón compartido y, por omisión, NO
-- envía: deja un borrador que una persona manda, edita o descarta
-- (site_settings.email_agent_mode = 'borrador' | 'automatico'; sin fila = borrador).
--
-- Un borrador es una fila más del hilo con `is_draft` e `internal`. Que también
-- sea interna es la red de seguridad: todo lo que ya excluye notas internas
-- (el historial de la IA, por ejemplo) lo excluye sin enterarse de que existe.
--
-- Hay que aplicarla ANTES de desplegar el código: la bandeja lee `is_draft`.

alter table public.channel_messages
  add column if not exists is_draft boolean not null default false;

-- Un borrador nunca puede parecer enviado ni visible para el cliente.
alter table public.channel_messages
  drop constraint if exists channel_messages_borrador_no_enviado;
alter table public.channel_messages
  add constraint channel_messages_borrador_no_enviado
  check (not is_draft or (direction = 'out' and internal and sent_at is null and scheduled_for is null));

-- Uno por conversación: el correo más reciente reemplaza al borrador anterior.
create unique index if not exists idx_channel_messages_borrador
  on public.channel_messages(conversation_id)
  where is_draft;

comment on column public.channel_messages.is_draft is
  'Borrador de la IA pendiente de que una persona lo envíe. Nunca se ha mandado al cliente.';

notify pgrst, 'reload schema';
