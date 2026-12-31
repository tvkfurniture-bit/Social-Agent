/** Config.gs - constants and Script Property access. No secrets in code. */
var CONFIG = {
  SCHEMA_VERSION: '1.1.0',
  ROOT_FOLDER_NAME: 'SocialAgent',
  CONTROL_FILE_NAME: 'SA_Control',
  LOCK_WAIT_MS: 20000,
  PAGE_SIZE_DEFAULT: 50,
  PAGE_SIZE_MAX: 200,
  CELL_LIMIT: 49000,
  STANDARD_COLUMNS: ['created_at', 'created_by', 'updated_at', 'updated_by', 'deleted_at', 'row_version'],
  BRAND_FOLDERS: ['Brand Identity', 'Logos', 'Product Images', 'Generated Images', 'Videos',
    'Carousel Assets', 'Approved Content', 'Published Content', 'Campaign Assets', 'Reports']
};

/** Tests set this to 'TEST_' so they can never touch live properties. */
var ENV_PREFIX = '';

function getProp_(key) {
  return PropertiesService.getScriptProperties().getProperty(ENV_PREFIX + key);
}

function setProp_(key, value) {
  PropertiesService.getScriptProperties().setProperty(ENV_PREFIX + key, String(value));
}

function deleteProp_(key) {
  PropertiesService.getScriptProperties().deleteProperty(ENV_PREFIX + key);
}

function rootFolderName_() {
  return CONFIG.ROOT_FOLDER_NAME + (ENV_PREFIX ? '_' + ENV_PREFIX.replace(/_$/, '') : '');
}
