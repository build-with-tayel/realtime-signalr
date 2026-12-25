targetScope = 'subscription'

@description('Lowercase, kebab-case name used as the base for every resource name.')
@minLength(2)
@maxLength(24)
param applicationName string

@description('Deployment environment represented by these resources.')
@allowed([
  'dev'
  'staging'
  'prod'
])
param environmentName string

@description('Azure region in which the resource group and its resources are deployed.')
param location string

@description('Short region identifier used to keep generated resource names readable.')
@minLength(2)
@maxLength(6)
param locationCode string

@description('Optional tags to add alongside the required workload tags.')
param additionalTags object = {}

@description('App Service plan SKU. B1 supports Always On for the educational demo.')
param appServicePlanSkuName string = 'B1'

@description('Linux App Service runtime stack for the backend API.')
param linuxFxVersion string = 'DOTNETCORE|11.0'

var resourceNamePrefix = '${applicationName}-${environmentName}-${locationCode}'
var resourceGroupName = 'rg-${resourceNamePrefix}'
var requiredTags = {
  application: applicationName
  environment: environmentName
  managedBy: 'Bicep'
  workload: 'realtime-signalr'
}
var tags = union(additionalTags, requiredTags)

// Resource group boundary for one isolated SignalR environment.
resource environmentResourceGroup 'Microsoft.Resources/resourceGroups@2025-04-01' = {
  name: resourceGroupName
  location: location
  tags: tags
}

module observability 'modules/observability.bicep' = {
  name: 'observability'
  scope: environmentResourceGroup
  params: {
    location: location
    resourceNamePrefix: resourceNamePrefix
    tags: tags
  }
}

module appService 'modules/app-service.bicep' = {
  name: 'app-service'
  scope: environmentResourceGroup
  params: {
    applicationInsightsConnectionString: observability.outputs.applicationInsightsConnectionString
    environmentName: environmentName
    linuxFxVersion: linuxFxVersion
    location: location
    resourceNamePrefix: resourceNamePrefix
    skuName: appServicePlanSkuName
    tags: tags
    webAppName: 'app-${resourceNamePrefix}-${uniqueString(subscription().id, environmentName)}'
  }
}

output resourceGroupName string = environmentResourceGroup.name
output resourceGroupId string = environmentResourceGroup.id
output resourceNamePrefix string = resourceNamePrefix
output location string = location
output tags object = tags
output appServiceName string = appService.outputs.appServiceName
output appServiceUrl string = appService.outputs.appServiceUrl
output signalRHubUrl string = appService.outputs.signalRHubUrl
output applicationInsightsName string = observability.outputs.applicationInsightsName
