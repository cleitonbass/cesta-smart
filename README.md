# 🛒 CestaSmart — Assistente Inteligente de Compras (PWA)

Web App (PWA) **mobile-first**, 100% estático e pronto para publicação imediata no **GitHub Pages**, projetado para uso com uma só mão dentro do supermercado — mesmo offline ou sob iluminação forte.

🔗 **Link do GitHub Pages:** [https://cleitonbass.github.io/cesta-smart/](https://cleitonbass.github.io/cesta-smart/)

---

## ✨ Principais Funcionalidades

### 1. Lista e Carrinho de Compras
- **Alternância rápida** entre **Minha Lista** (planejamento) e **Meu Carrinho** (compras em andamento).
- **Marcação automática:** ao adicionar no carrinho um item que já existe na lista (por nome ou EAN-13), ele é marcado automaticamente como *pego/comprado*.
- **Gestão completa:** nome, preço unitário, quantidade (incluindo decimais para `kg`/`L`), unidade, categoria (10 categorias com ícones e filtros) e código de barras opcional.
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
- **Alerta de variação de preço:** compara automaticamente o preço atual com o último valor pago no histórico, exibindo selos claros (`▲ +X%` em vermelho ou `▼ -X%` em verde).

### 4. Exportação, PWA, Offline e Temas
- **Exportar Lista:** envio direto para WhatsApp, compartilhamento nativo do celular, cópia de texto formatado ou download `.txt`.
- **Balanço em PDF:** geração local via `jsPDF` + `autoTable` (via CDN) com cabeçalho, resumo orçamento vs. gasto, tabela de itens com variação de preço e resumo por categoria.
- **Persistência segura + Proteção contra botão Voltar:** salvamento automático em tempo real com **IndexedDB + `localStorage`** e controle de histórico (`popstate`) para fechar modais/voltar abas sem sair acidentalmente do app.
- **Temas e Alto Contraste:** modo Claro, Escuro, Automático, cor de destaque personalizável e opção **Alto Contraste (Supermercado)**.

---

## 📁 Estrutura de Pastas

```text
cesta-smart/
├── index.html                    # Shell HTML5 semântico + Tailwind CSS via CDN
├── manifest.json                 # Manifesto PWA (caminhos relativos)
├── sw.js                         # Service Worker para cache offline
├── README.md
├── assets/
│   ├── css/
│   │   └── styles.css            # Design system, temas, alto contraste e ergonomia mobile
│   └── icons/
│       ├── icon.svg              # Ícone vetorial personalizado
│       ├── icon-192.png          # Ícone PWA 192x192
│       ├── icon-512.png          # Ícone PWA 512x512
│       ├── apple-touch-icon.png  # Ícone iOS 180x180
│       └── favicon-32.png        # Favicon 32x32
└── js/
    ├── app.js                    # Controlador principal, rotas/Voltar e eventos
    ├── config/
    │   ├── constants.js          # Categorias, unidades, portais SEFAZ e dados de exemplo
    │   └── firebase-config.js    # Credenciais opcionais do Firebase
    ├── services/
    │   ├── storage.js            # Persistência automática IndexedDB + localStorage
    │   ├── historyAnalytics.js   # Histórico de preços, comparador e estatísticas
    │   ├── ocrService.js         # Câmera (MediaDevices) + Tesseract.js OCR
    │   ├── scannerService.js     # html5-qrcode, Open Food Facts e parser NFC-e (44 dígitos)
    │   ├── exportService.js      # Exportação WhatsApp/TXT e PDF (jsPDF)
    │   └── firebaseSync.js       # Integração opcional Firebase Auth (Google) + Firestore
    └── ui/
        ├── formatters.js         # Formatação BRL, datas, normalização e segurança HTML
        ├── toast.js              # Sistema de notificações toast
        ├── chartView.js          # Gráfico de evolução de gastos
        └── renderers.js          # Renderizadores modulares da interface
```

---

## ☁️ Configuração Opcional: Sincronização com Conta Google (Firebase)

O **CestaSmart** funciona 100% offline/local sem qualquer configuração. Se desejar habilitar login com Google e sincronização entre dispositivos:

1. Acesse o [Console do Firebase](https://console.firebase.google.com/) e crie um projeto gratuito (plano Spark).
2. Em **Authentication → Sign-in method**, ative o provedor **Google**.
3. Em **Authentication → Settings → Authorized domains**, adicione o domínio do seu GitHub Pages (ex.: `cleitonbass.github.io`).
4. Em **Firestore Database**, crie o banco de dados e configure as regras de segurança abaixo para que cada usuário acesse apenas os próprios dados:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/cestasmart/{docId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

5. Em **Configurações do Projeto → Seus apps → Web (`</>`)**, copie o objeto `firebaseConfig`.
6. Insira as credenciais de uma das duas formas:
   - **No código:** edite [`js/config/firebase-config.js`](js/config/firebase-config.js) preenchendo `DEFAULT_FIREBASE_CONFIG`.
   - **Direto pelo aplicativo:** abra a aba **Ajustes → Conta Google → Configurar credenciais do Firebase** e cole o JSON do `firebaseConfig`.

---

## 🚀 Rodando Localmente ou Publicando no GitHub Pages

### Rodar localmente
Como o projeto utiliza módulos ES6+ (`type="module"`) e Service Worker, sirva os arquivos via servidor HTTP local:

```bash
python3 -m http.server 8080
```

Depois abra `http://localhost:8080` no navegador.

### Publicar no GitHub Pages
1. No repositório do GitHub, acesse **Settings → Pages**.
2. Em **Build and deployment**, selecione **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`.
3. Aguarde ~1 minuto e acesse sua URL HTTPS (necessária para câmera e instalação PWA em smartphones):
   `https://cleitonbass.github.io/cesta-smart/`
