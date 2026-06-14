const { initDatabase } = require('../database/init');
const dataIntegration = require('../services/dataIntegration');
const rfmService = require('../services/rfmService');
const tagService = require('../services/tagService');
const alertService = require('../services/alertService');
const recommendationService = require('../services/recommendationService');
const reportService = require('../services/reportService');

function initSampleData() {
  console.log('=== Initializing CDP Sample Data ===\n');
  
  console.log('Step 1: Initialize database...');
  initDatabase();
  console.log('✓ Database initialized\n');
  
  console.log('Step 2: Run data integration (CRM, Orders, CS, Social)...');
  const integrationResults = dataIntegration.runDataIntegration();
  console.log(`✓ CRM: ${integrationResults.crmResults.length} customers`);
  console.log(`✓ Orders: ${integrationResults.orderResults.length} orders`);
  console.log(`✓ Customer Service: ${integrationResults.csResults.length} interactions`);
  console.log(`✓ Social Media: ${integrationResults.socialResults.length} interactions\n`);
  
  console.log('Step 3: Calculate RFM for all customers...');
  const rfmResults = rfmService.calculateAllCustomersRFM();
  console.log(`✓ RFM calculated for ${rfmResults.length} customers\n`);
  
  console.log('Step 4: Generate customer tags...');
  const tagResults = tagService.generateAllCustomerTags();
  console.log(`✓ Tags generated for ${tagResults.length} customers\n`);
  
  console.log('Step 5: Generate recommendations...');
  const recResults = recommendationService.generateAllRecommendations();
  console.log(`✓ Recommendations generated for ${recResults.length} customers\n`);
  
  console.log('Step 6: Check and trigger alerts...');
  const alertResults = alertService.checkAndTriggerAlerts();
  console.log(`✓ ${alertResults.length} alerts triggered\n`);
  
  console.log('Step 7: Generate daily insight report...');
  const report = reportService.generateDailyInsightReport();
  console.log(`✓ Report generated: ${report.title}\n`);
  
  console.log('=== Sample Data Initialization Complete ===');
  console.log('\nSummary:');
  console.log(`  - Customers: ${rfmResults.length}`);
  console.log(`  - Orders: ${integrationResults.orderResults.length}`);
  console.log(`  - Interactions: ${integrationResults.csResults.length + integrationResults.socialResults.length}`);
  console.log(`  - Alerts: ${alertResults.length}`);
  console.log(`  - Report: ${report.title}`);
}

initSampleData();
