# Indicadores de Faturamento

Demonstração de portfólio de **Ricardo Batista**, desenvolvida a partir de uma necessidade de controle interno. O painel consolida lançamentos fictícios, permite filtrar os indicadores e mostra as notas que compõem cada total.

![Painel de faturamento com dados fictícios](docs/painel-demo.png)

## O que explorar

- **Visão geral.** Bruto, líquido, ISS, retenções, quantidade de notas, clientes faturados e ticket médio. Use os filtros de ano, mês, dias, empresa, operação e cliente.
- **Detalhamento.** Selecione um ponto dos gráficos, uma barra diária ou um item dos rankings para abrir as notas que compõem o valor. A tabela permite pesquisar e exportar o recorte em Excel.
- **Atualização.** No menu lateral, abra **Atualizar faturamento**. Clique em **Simular atualização** ou baixe e importe a planilha de exemplo. Confira as notas incluídas, alteradas ou removidas antes de aplicar.
- **Histórico.** Consulte as atualizações da sessão e restaure a base fictícia inicial. Os atalhos de auditoria, diagnóstico e aviso de atualização também estão disponíveis.

## Como os indicadores são calculados

| Indicador           | Cálculo                                             |
| ------------------- | --------------------------------------------------- |
| Faturamento bruto   | Soma dos valores brutos das notas filtradas         |
| Faturamento líquido | Soma dos valores líquidos das notas filtradas       |
| Impostos            | Soma do ISS informado nas notas fictícias           |
| Retenções           | Soma dos valores retidos na base de exemplo         |
| Notas fiscais       | Contagem distinta por empresa e número da nota      |
| Clientes faturados  | Contagem distinta de clientes presentes no recorte  |
| Ticket médio        | Faturamento bruto dividido pela quantidade de notas |

Os gráficos mensais mostram a evolução dos anos selecionados. O mês selecionado determina os cartões, as barras diárias e os rankings. Ao aplicar uma planilha, o comparador substitui os registros das operações e dos meses presentes no arquivo, preservando os demais períodos.

A base é gerada de forma determinística em TypeScript. Os valores tributários servem como exemplos de cálculo. As atualizações ficam armazenadas na sessão da aba e o aviso por e-mail é uma simulação. O projeto roda integralmente no navegador e pode ser hospedado como site estático.

## Executar localmente

Requisito: Node.js 24 ou superior.

```bash
npm ci
npm run dev
```

Para gerar e visualizar o build de produção:

```bash
npm run build
npm run preview
```

## Publicar no GitHub Pages

1. Crie um repositório público vazio, por exemplo, `indicadores-faturamento-demo`.
2. Envie todo o conteúdo desta pasta à raiz do repositório, incluindo o diretório `.github`.
3. Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions** em **Source**.
4. Na aba **Actions**, abra **Publicar demo no GitHub Pages**. Se o primeiro envio ocorreu antes da configuração do Pages, clique em **Run workflow** com o branch `main`.
5. Copie o endereço publicado em **Settings → Pages** para a seção **About** do repositório ou para o seu portfólio.

O fluxo incluído roda `npm ci`, valida o TypeScript e publica o build a cada envio para `main`. Os caminhos dos arquivos são relativos e funcionam em repositórios com nomes diferentes.

[Documentação oficial do GitHub Pages](https://docs.github.com/pt/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Tecnologias

React, TypeScript, Vite, CSS, gráficos em SVG e leitura e exportação de arquivos XLSX no navegador.
