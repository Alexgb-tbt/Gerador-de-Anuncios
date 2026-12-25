# Gerador de Anúncios

Aplicação web para criar e sincronizar anúncios da Congregação Alfredo Chaves.

## Executar

1. Instale o Node.js.
2. Abra um terminal nesta pasta e execute `npm install`.
3. Execute `npm run dev` e abra o endereço indicado no terminal.

## Recursos

- Histórico de anúncios importado do projeto original e salvamento automático no navegador.
- Edição de cabeçalho, orações, anúncios e trechos em negrito.
- Prévia e impressão em PDF (selecione “Salvar como PDF” na janela de impressão).
- Edição das necessidades locais e cópia formatada para WhatsApp.
- Importação e exportação de backup do histórico em JSON.
- Importação de PDF original privado com cópia editável do texto extraído, além de TXT, MD, CSV e JSON.
- No histórico, PDFs de anúncios existentes podem ser extraídos e arquivados separadamente, sem alterar o anúncio; o arquivo e o texto são sincronizados na conta.
- Sincronização privada entre dispositivos com conta Supabase.

## Ativar sincronização entre dispositivos

1. Crie um projeto em [supabase.com](https://supabase.com/).
2. No painel do projeto, abra o **SQL Editor**, cole e execute `supabase/schema.sql`.
3. No painel do projeto, copie a **Project URL** e a chave pública **anon/publishable** em **Project Settings → API**. Nunca use nem compartilhe a chave `service_role`.
4. Na pasta do projeto, copie `.env.example` para `.env.local` e preencha:

   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-publica
   ```

5. Reinicie o aplicativo. Crie uma conta com e-mail e senha na tela de acesso. No primeiro acesso, os anúncios deste navegador são copiados para a nuvem. Em outros dispositivos, entre com a mesma conta.

Os dados na nuvem são protegidos por políticas que permitem a cada conta acessar apenas o próprio espaço de trabalho. Quando uma conta já tem dados na nuvem, eles substituem os dados locais daquele navegador. Alterações feitas enquanto conectado sincronizam automaticamente.

Para importar e guardar os PDFs originais, execute novamente `supabase/schema.sql` no SQL Editor. O script cria um bucket privado, limitado a PDFs de até 20 MB, com acesso restrito à conta proprietária.

Sem as credenciais Supabase, o aplicativo continua funcionando em modo local, mas os dados ficam somente naquele navegador. Para acessar por outros dispositivos, o site também precisa estar publicado em um endereço permanente; o endereço temporário de desenvolvimento não é uma hospedagem permanente.
