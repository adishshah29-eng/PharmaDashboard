import { extractKys } from "./src/lib/gemini/kys";

const dummyKysText = `
Know-Your-Supplier (KYS) Form
Company Name: Acme Pharma Corp
Country: Germany
Status: prospect
Evaluator: John Doe
Year Incorporated: 2005
Website: www.acmepharma.com
Registered Address: 123 Pharma Strasse, Berlin
Parent Company: Global Health Inc
Product Categories: API, Excipients
Manufacturing Type: Contract Manufacturing
Facilities Cities: Berlin, Munich
Export Countries: USA, UK, France
Turnover Global: 50000000
Turnover Export: 30000000
Turnover Domestic: 20000000
Regulatory: GMP certified (Yes), FDA registered (Yes)
Technical: DMF available for all APIs
Commercial: Payment terms 30 days net
Ethics: No sanctions or red flags reported.
Red Flags: None.
Outstanding Info: Waiting for updated GMP certificate.
Preliminary Recommendation: Proceed with qualification.

Contacts:
1. Role: Quality Manager
   Name: Jane Smith
   Title: Dr.
   Email: jane.smith@acmepharma.com
   Phone: +49 123 456 789

2. Role: Sales Director
   Name: Bob Jones
   Title: Mr.
   Email: bob.jones@acmepharma.com
   Phone: +49 987 654 321
`;

async function main() {
  console.log("Testing KYS Extraction...");
  try {
    const result = await extractKys(dummyKysText);
    console.log("SUCCESS! Extraction result:");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("FAILED:");
    console.error(error);
  }
}

main();
