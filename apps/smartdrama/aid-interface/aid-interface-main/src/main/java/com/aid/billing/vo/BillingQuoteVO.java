package com.aid.billing.vo;

import com.aid.common.annotation.DisplayText;
import java.math.BigDecimal;
import java.util.Map;
import java.util.List;

import lombok.Data;

/** 无副作用的用户侧权威报价。 */
@Data
public class BillingQuoteVO
{
    private String quoteType;
    private String modelCode;
    private Boolean isFree;
    /** The user's own provider account is billed (MuAPI): no SmartDrama credits, but not free. */
    private Boolean ownKey;
    private Boolean matched;
    private String skuCode;
    private String skuName;
    private String meterType;
    private String unit;
    @DisplayText
    private String unitName;
    private Map<String, Object> matchConditions;
    private Integer quantity;
    private BigDecimal amount;
    private BigDecimal preHoldAmount;
    private Boolean determined;
    private Boolean estimated;
    @DisplayText
    private String displayText;

    /** 多模型/多调用业务报价明细；直接媒体报价为空。 */
    private List<BillingQuoteVO> items;
}
