import { loadOrganization, type Organization } from './index.js'

export const northwind: Organization = loadOrganization({
  ORG_NAME: 'Northwind',
  COMPANIES: JSON.stringify([
    {
      key: 'northwind',
      name: 'Northwind',
      taxId: '11.222.333/0001-81',
      payday: 'o salário cai no último dia útil do mês',
      emailDomains: ['northwind.example'],
      signer: 'ana@example.com',
    },
    {
      key: 'northwind-labs',
      name: 'Northwind Labs',
      taxId: '11.444.777/0001-61',
      payday: 'o salário cai no dia 5 de cada mês',
      emailDomains: ['labs.northwind.example'],
      signer: 'marcos@example.com',
    },
  ]),
  EXIT_PLATFORM: JSON.stringify({
    name: 'plataforma da Northwind',
    access: 'à plataforma da Northwind',
    screen: 'tela de saída do painel da Northwind',
    effect: 'A tela troca o e-mail e tira o acesso de administração.',
    url: 'https://panel.northwind.example/exits',
  }),
  SIGNATURE_GUIDE_URL: 'https://brand.northwind.example',
  INTERNSHIP_AGENCY: 'Agência Estágio Certo',
  MANUAL_REVOCATIONS: 'Design tool, Notes tool',
})
