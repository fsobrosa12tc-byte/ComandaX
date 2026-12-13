# ComandaX Printer Bridge — Agente Local ESC/POS (58mm / 80mm)

> Propriedade intelectual exclusiva da **Marks AI Tecnologia e Engenharia de Software Ltda** (Passo Fundo, RS).

Serviço standalone em **Node.js + TypeScript** que se conecta ao **Supabase Realtime** (filtrado por `restaurante_id` com token JWT de terminal protegido por RLS), formata cupons não-fiscais em **ESC/POS nativo** e dispara para impressoras térmicas via **Rede TCP/IP (`porta 9100`)** ou **USB** em menos de 3 segundos.

---

## 1. Pré-requisitos

- **Node.js 20+** instalado na máquina do caixa/cozinha.
- Impressora térmica ESC/POS (Epson, Elgin, Bematech, Daruma, Tanca, etc.) em bobina **80mm** ou **58mm**.

---

## 2. Instalação e Configuração Rápida

```bash
cd printer-bridge
npm install
cp .env.example .env
```

Edite `.env` com as credenciais do terminal:
- `SUPABASE_URL` e `SUPABASE_ANON_KEY`
- `COMANDAX_TERMINAL_TOKEN`: JWT de terminal vinculado ao restaurante em `equipe_usuarios`
- `COMANDAX_RESTAURANTE_ID`: UUID do restaurante
- `PRINTER_PAPER_WIDTH_MM`: `80` ou `58`
- `PRINTER_SECTOR`: `todos`, `cozinha`, `bar` ou `copa`
- `PRINTER_TRANSPORT`:
  - `tcp` → informe `PRINTER_TCP_HOST` (ex: `192.168.0.100`) e `PRINTER_TCP_PORT=9100`
  - `usb` → informe `PRINTER_USB_PATH` (`/dev/usb/lp0` no Linux ou `\\localhost\ImpressoraTermica` no Windows)
  - `dry-run` → exibe o cupom ESC/POS no terminal para testes sem impressora física

### Compilar e Executar

```bash
npm run build
npm start
```

---

## 3. Empacotamento e Execução como Serviço (Produção)

### Windows (Serviço Automático com NSSM ou PM2)
1. Compile o projeto: `npm run build`
2. Instale como serviço de inicialização automática:
   ```powershell
   npm install -g pm2 pm2-windows-startup
   pm2-startup install
   pm2 start dist/index.js --name comandax-printer-bridge
   pm2 save
   ```
3. Para impressora USB no Windows, compartilhe a impressora na rede local (ex: `ImpressoraCozinha`) e configure `PRINTER_USB_PATH=\\localhost\ImpressoraCozinha`.

### Linux (Daemon `systemd`)
1. Compile o projeto: `npm run build`
2. Adicione o usuário ao grupo `lp` se usar USB (`/dev/usb/lp0`):
   ```bash
   sudo usermod -aG lp $USER
   ```
3. Crie `/etc/systemd/system/comandax-printer-bridge.service`:
   ```ini
   [Unit]
   Description=ComandaX Printer Bridge ESC/POS
   After=network-online.target

   [Service]
   Type=simple
   WorkingDirectory=/opt/comandax/printer-bridge
   EnvironmentFile=/opt/comandax/printer-bridge/.env
   ExecStart=/usr/bin/node /opt/comandax/printer-bridge/dist/index.js
   Restart=always
   RestartSec=3

   [Install]
   WantedBy=multi-user.target
   ```
4. Ative e inicie:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now comandax-printer-bridge
   ```
