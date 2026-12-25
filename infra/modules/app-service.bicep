targetScope = 'resourceGroup'

param applicationInsightsConnectionString string
param environmentName string
param linuxFxVersion string
param location string
param resourceNamePrefix string
param skuName string
param tags object
param webAppName string

// Dedicated Basic plan keeps the educational API awake between streaming demos.
resource appServicePlan 'Microsoft.Web/serverfarms@2025-03-01' = {
  name: 'plan-${resourceNamePrefix}'
  location: location
  kind: 'linux'
  tags: tags
  sku: {
    name: skuName
    capacity: 1
  }
  properties: {
    reserved: true
  }
}

// Linux web app hosts the published ASP.NET Core order-tracking API.
resource appService 'Microsoft.Web/sites@2025-03-01' = {
  name: webAppName
  location: location
  kind: 'app,linux'
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    clientAffinityEnabled: true
    httpsOnly: true
    serverFarmId: appServicePlan.id
    siteConfig: {
      alwaysOn: true
      healthCheckPath: '/health'
      appSettings: [
        {
          name: 'ApplicationInsightsAgent_EXTENSION_VERSION'
          value: '~3'
        }
        {
          name: 'XDT_MicrosoftApplicationInsights_Mode'
          value: 'recommended'
        }
        {
          name: 'XDT_MicrosoftApplicationInsights_PreemptSdk'
          value: '1'
        }
        {
          name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
          value: applicationInsightsConnectionString
        }
        {
          name: 'ASPNETCORE_ENVIRONMENT'
          value: environmentName == 'prod' ? 'Production' : environmentName == 'staging' ? 'Staging' : 'Development'
        }
      ]
      ftpsState: 'Disabled'
      http20Enabled: true
      webSocketsEnabled: true
      linuxFxVersion: linuxFxVersion
      minTlsVersion: '1.2'
    }
  }
}

output appServiceName string = appService.name
output appServiceUrl string = 'https://${appService.properties.defaultHostName}'

output signalRHubUrl string = 'https://${appService.properties.defaultHostName}/hubs/orders'
