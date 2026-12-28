/**
 * 统一错误码映射
 * 与后端 com.ruoyi.common.core.domain.AjaxResult 中的 code 对应
 */
const errorCode: Record<string, string> = {
  '400': 'Invalid request parameters',
  '401': 'Authentication failed; cannot access system resources',
  '403': 'You do not have permission for this action',
  '404': 'The requested resource does not exist',
  '408': 'Request timed out',
  '429': 'Too many requests. Please try again later',
  '500': 'Internal server error',
  '501': 'Service not implemented',
  '502': 'Gateway error',
  '503': 'Service unavailable',
  '601': 'Runtime exception',
  default: 'Unknown system error. Please report it to an administrator'
};

export default errorCode;
