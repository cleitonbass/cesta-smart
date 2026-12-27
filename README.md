# CestaSmart — Assistente Inteligente de Compras (PWA)

Web App (PWA) **mobile-first**, 100% estático e pronto para publicação no **GitHub Pages**, projetado para uso firme e confortável com uma só mão dentro do supermercado — mesmo offline ou sob iluminação forte.

**Link do GitHub Pages:** [https://cleitonbass.github.io/cesta-smart/](https://cleitonbass.github.io/cesta-smart/)

---

## Principais Funcionalidades

### 1. Lista e Carrinho de Compras
- **Alternância rápida** entre **Minha Lista** (planejamento) e **Meu Carrinho** (compras em andamento).
- **Marcação automática:** ao adicionar no carrinho um item que já existe na lista (por nome ou EAN-13), ele é marcado automaticamente como *pego/comprado*.
- **Gestão completa:** nome, preço unitário, quantidade (incluindo decimais para `kg`/`L`), unidade, 10 categorias com ícones vetoriais SVG e código de barras opcional.
- **Busca em tempo real e ordenação com um toque:** por menor/maior preço, ordem alfabética (A–Z), maior quantidade, recentes ou pendentes primeiro.
- **Limpeza segura:** botões separados para limpar **Minha Lista** ou **Meu Carrinho**, sempre exigindo confirmação em modal.

### 2. Câmera OCR, Produtos Sem Preço e Nota Fiscal (NFC-e)
- **Leitura de etiquetas por câmera (OCR):** usa `MediaDevices API` + `Tesseract.js` (via CDN, idioma `por`) para extrair nome e preço diretamente da gôndola (com fallback de foto da galeria) e abrir um modal de confirmação antes de salvar.
- **Produtos sem preço na prateleira:** permite adicionar ao carrinho com preço pendente, destacando o item com selo **"Preço Pendente"** e filtro rápido **"Pendentes"**.
- **Histórico + Open Food Facts:** ao escanear um código de barras (`EAN-13`) ou digitar um produto sem preço, busca automaticamente o último preço pago no histórico local (como estimativa editável) e consulta a API aberta **Open Food Facts** para preencher o nome do produto.
- **Modo de Revisão no Leitor de Preços:** atalho clicável no topo do carrinho (`"N itens pendentes"`) que abre um fluxo focado item a item com teclado numérico já ativado e botão **"Salvar e Próximo"** — além de um alerta suave antes de finalizar a compra ou gerar o PDF caso restem itens sem preço.
- **Scanner de Nota Fiscal (NFC-e):** usa `html5-qrcode` (via CDN) para ler o QR Code ou chave de 44 dígitos, decodificar UF, CNPJ, número/série e abrir o link oficial da **SEFAZ estadual** (todos os 27 estados mapeados, sem limitações de CORS do GitHub Pages).

### 3. Orçamento, Histórico e Variação de Preços
- **Estabelecimento e orçamento máximo:** barra de progresso visual com alertas ao atingir 80% ou ultrapassar o limite.
- **Histórico de compras e gráficos:** salva data, mercado, itens e total ao finalizar a compra, exibindo KPIs e gráfico de evolução de gastos (`Chart.js` via CDN com fallback SVG offline).
- **Alerta de variação de preço:** compara automaticamente o preço atual com o último valor pago no histórico, exibindo selos claros de aumento ou economia.

### 4. Instalação como App (Android e iPhone), Armazenamento Local e Temas
- **Instalação como Aplicativo (PWA):** botão **Instalar** no cabeçalho e na aba **Ajustes**, com disparo direto do instalador nativo no **Android (Chrome/Edge)** e guia visual passo a passo para **iPhone / iPad (Safari — Compartilhar → Adicionar à Tela de Início)**.
- **Armazenamento 100% Local + Backup JSON:** salvamento automático em tempo real com **IndexedDB + `localStorage`**, sem necessidade de cadastro ou nuvem, além de exportação/importação completa em arquivo `.json`.
- **Rolagem firme e proteção contra Voltar:** shell mobile com cabeçalho e barra inferior rígidos, rolagem travada no eixo vertical (`touch-action: pan-y` + `overscroll-behavior: none`) sem efeito gelatina, e tratamento de histórico (`popstate`) para evitar saídas acidentais.
- **Exportação:** lista/carrinho para WhatsApp, compartilhamento nativo, texto, `.txt` e relatório completo em **PDF** (`jsPDF` + `autoTable`).
- **Temas e Alto Contraste:** modo Claro, Escuro, Automático, cor de destaque personalizável e opção **Alto Contraste (Supermercado)**.

---

## Estrutura de Pastas

```text
cesta-smart/
├── index.html                    # Shell HTML5 mobile-first + Tailwind CSS via CDN
├── manifest.json                 # Manifesto PWA (Android e iOS)
├── sw.js                         # Service Worker para cache offline
├── README.md
├── assets/
│   ├── css/
│   │   └── styles.css            # Design system, rolagem firme travada, temas e alto contraste
│   └── icons/
│       ├── icon.svg              # Ícone vetorial personalizado
│       ├── icon-192.png          # Ícone PWA 192x192
│       ├── icon-512.png          # Ícone PWA 512x512
│       ├── apple-touch-icon.png  # Ícone iOS 180x180
│       └── favicon-32.png        # Favicon 32x32
└── js/
    ├── app.js                    # Controlador principal, rotas/Voltar e instalador PWA
    ├── config/
    │   └── constants.js          # Categorias, unidades, portais SEFAZ e dados de exemplo
    ├── services/
    │   ├── storage.js            # Persistência automática IndexedDB + localStorage + JSON
    │   ├── historyAnalytics.js   # Histórico de preços, comparador e estatísticas
    │   ├── ocrService.js         # Câmera (MediaDevices) + Tesseract.js OCR
    │   ├── scannerService.js     # html5-qrcode, Open Food Facts e parser NFC-e (44 dígitos)
    │   └── exportService.js      # Exportação WhatsApp/TXT e PDF (jsPDF)
    └── ui/
        ├── icons.js              # Biblioteca de ícones SVG modernos (estilo linear)
        ├── formatters.js         # Formatação BRL, datas, normalização e segurança HTML
        ├── toast.js              # Sistema de notificações toast
        ├── chartView.js          # Gráfico de evolução de gastos
        └── renderers.js          # Renderizadores modulares da interface
```

---

## Rodando Localmente

```bash
python3 -m http.server 8080
```

Abra `http://localhost:8080` no navegador.
