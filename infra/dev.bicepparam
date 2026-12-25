using './main.bicep'

param applicationName = 'signalr'
param environmentName = 'dev'
param location = 'eastus2'
param locationCode = 'eus2'
param appServicePlanSkuName = 'B1'
param linuxFxVersion = 'DOTNETCORE|11.0'
param additionalTags = {
  purpose: 'educational-demo'
}
